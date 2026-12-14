import assert from 'node:assert/strict'
import test from 'node:test'
import Database from 'better-sqlite3'
import express from 'express'
import { createRequireApprovedPersonnel } from './approvedPersonnel.js'
import { runMigrations } from './migrate.js'
import {
  createRescueAssignmentEventHub,
  createRescueAssignmentRouter,
} from './rescueAssignmentRoutes.js'

const roles = new Set(['SUPER_ADMIN', 'DISASTER_AUTHORITY', 'POLICE', 'FIRE', 'RESCUE_OPERATOR'])
const profiles = [
  { id: 'dispatcher-1', full_name: 'Dispatcher', role: 'DISASTER_AUTHORITY', authorization_status: 'APPROVED' },
  { id: 'driver-1', full_name: 'Driver One', role: 'RESCUE_OPERATOR', authorization_status: 'APPROVED' },
  { id: 'driver-2', full_name: 'Driver Two', role: 'RESCUE_OPERATOR', authorization_status: 'APPROVED' },
  { id: 'analyst-1', full_name: 'Analyst', role: 'ANALYST', authorization_status: 'APPROVED' },
]
const usersByToken = {
  dispatcher: 'dispatcher-1',
  driver1: 'driver-1',
  driver2: 'driver-2',
  analyst: 'analyst-1',
}

const createSupabaseStub = () => ({
  auth: {
    getUser: async (token) => usersByToken[token]
      ? { data: { user: { id: usersByToken[token] } }, error: null }
      : { data: { user: null }, error: new Error('Invalid access token') },
  },
  from: () => {
    const filters = []
    const query = {
      select() { return this },
      eq(column, value) { filters.push([column, value]); return this },
      maybeSingle: async () => ({
        data: profiles.find((profile) => filters.every(([key, value]) => profile[key] === value)) ?? null,
        error: null,
      }),
      then(resolve, reject) {
        const data = profiles.filter((profile) => filters.every(([key, value]) => profile[key] === value))
        return Promise.resolve({ data, error: null }).then(resolve, reject)
      },
    }
    return query
  },
})

const createDatabase = () => {
  const db = new Database(':memory:')
  db.exec(`
    CREATE TABLE incidents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, severity TEXT NOT NULL,
      location TEXT NOT NULL, coordinates TEXT NOT NULL, affected_people INTEGER NOT NULL,
      resources TEXT NOT NULL, status TEXT NOT NULL, assigned_resources TEXT NOT NULL
    );
    CREATE TABLE vehicles (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, team TEXT NOT NULL, status TEXT NOT NULL,
      location TEXT NOT NULL, coordinates TEXT NOT NULL, assigned_incident TEXT,
      estimated_arrival TEXT NOT NULL, route_status TEXT, destination TEXT, journey_status TEXT
    );
  `)
  runMigrations(db)
  db.prepare(`
    INSERT INTO incidents VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 'Active', '[]')
  `).run('INC-1', 'Warehouse fire', 'Fire', 'Critical', 'Riverside Ward', JSON.stringify({ lat: 14.44, lng: 79.98 }), 18)
  db.prepare(`
    INSERT INTO incidents VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 'Active', '[]')
  `).run('INC-2', 'Medical accident', 'Medical', 'High', 'Central Ward', JSON.stringify({ lat: 14.45, lng: 79.99 }), 6)
  const insertVehicle = db.prepare(`
    INSERT INTO vehicles VALUES (?, ?, ?, 'Available', ?, ?, NULL, 'Unavailable', NULL, NULL, 'Ready')
  `)
  insertVehicle.run('VEH-1', 'Fire Engine', 'Fire Alpha', 'Base One', JSON.stringify({ lat: 14.45, lng: 79.98 }))
  insertVehicle.run('VEH-2', 'Ambulance', 'Medical Bravo', 'Base Two', JSON.stringify({ lat: 14.46, lng: 79.99 }))
  return db
}

const startServer = async () => {
  const db = createDatabase()
  const app = express()
  const eventHub = createRescueAssignmentEventHub()
  const supabaseAdmin = createSupabaseStub()
  app.use(express.json())
  app.use('/api', createRescueAssignmentRouter({
    db,
    requireApprovedPersonnel: createRequireApprovedPersonnel(supabaseAdmin, roles),
    supabaseAdmin,
    eventHub,
  }))
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  return {
    db,
    eventHub,
    baseUrl: `http://127.0.0.1:${server.address().port}/api`,
    close: async () => {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
      db.close()
    },
  }
}

const request = (baseUrl, path, token, method = 'GET', body) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  },
  ...(body ? { body: JSON.stringify(body) } : {}),
})

test('dispatch authorization, assignment persistence, driver isolation, transitions, and live updates', async () => {
  const runtime = await startServer()
  try {
    assert.equal((await request(runtime.baseUrl, '/dispatch/assignments')).status, 401)
    assert.equal((await request(runtime.baseUrl, '/dispatch/recommendations', 'driver1', 'POST', { incidentId: 'INC-1' })).status, 403)
    assert.equal((await request(runtime.baseUrl, '/dispatch/recommendations', 'analyst', 'POST', { incidentId: 'INC-1' })).status, 403)

    const rec1Response = await request(runtime.baseUrl, '/dispatch/recommendations', 'dispatcher', 'POST', { incidentId: 'INC-1' })
    assert.equal(rec1Response.status, 201)
    const { recommendations: rec1 } = await rec1Response.json()
    assert.equal(rec1.length, 2)
    assert.ok(rec1.every((assignment) => assignment.status === 'RECOMMENDED'))
    assert.ok(rec1.every((assignment) => assignment.rationale.length >= 3))
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM rescue_assignment_history').get().count, 2)

    const rec2Response = await request(runtime.baseUrl, '/dispatch/recommendations', 'dispatcher', 'POST', { incidentId: 'INC-2' })
    assert.equal(rec2Response.status, 201)
    const { recommendations: rec2 } = await rec2Response.json()
    const rec1ForFire = rec1.find((item) => item.vehicleId === 'VEH-1')
    const rec2ForMedical = rec2.find((item) => item.vehicleId === 'VEH-2')
    assert.ok(rec1ForFire)
    assert.ok(rec2ForMedical)
    assert.equal(runtime.db.prepare('SELECT status FROM vehicles WHERE id = ?').get('VEH-1').status, 'Available')
    assert.equal(runtime.db.prepare('SELECT status FROM vehicles WHERE id = ?').get('VEH-2').status, 'Available')

    assert.equal((await request(
      runtime.baseUrl,
      `/dispatch/assignments/${rec1ForFire.id}/assign`,
      'driver1',
      'POST',
      { driverUserId: 'driver-1' },
    )).status, 403)
    assert.equal((await request(
      runtime.baseUrl,
      `/dispatch/assignments/${rec1ForFire.id}/assign`,
      'dispatcher',
      'POST',
      { driverUserId: 'analyst-1' },
    )).status, 400)
    const assignmentResponse = await request(
      runtime.baseUrl,
      `/dispatch/assignments/${rec1ForFire.id}/assign`,
      'dispatcher',
      'POST',
      { driverUserId: 'driver-1' },
    )
    assert.equal(assignmentResponse.status, 200)
    const assigned = await assignmentResponse.json()
    assert.equal(assigned.status, 'ASSIGNED')
    assert.equal(assigned.driverUserId, 'driver-1')
    assert.equal(runtime.db.prepare('SELECT status FROM vehicles WHERE id = ?').get('VEH-1').status, 'On Duty')
    assert.equal((await request(
      runtime.baseUrl,
      `/dispatch/assignments/${rec1ForFire.id}/assign`,
      'dispatcher',
      'POST',
      { driverUserId: 'driver-2' },
    )).status, 409)

    const secondAssignmentResponse = await request(
      runtime.baseUrl,
      `/dispatch/assignments/${rec2ForMedical.id}/assign`,
      'dispatcher',
      'POST',
      { driverUserId: 'driver-2' },
    )
    assert.equal(secondAssignmentResponse.status, 200)
    const secondAssignment = await secondAssignmentResponse.json()

    const driverAssignments = await request(runtime.baseUrl, '/driver/assignments', 'driver1')
    assert.equal(driverAssignments.status, 200)
    const driverRecords = await driverAssignments.json()
    assert.equal(driverRecords.length, 1)
    assert.equal(driverRecords[0].id, assigned.id)
    assert.equal(driverRecords[0].incident.name, 'Warehouse fire')
    assert.equal(driverRecords[0].routeGuidance.status, 'UNAVAILABLE')

    const secondDriverAssignments = await request(runtime.baseUrl, '/driver/assignments', 'driver2')
    const secondDriverRecords = await secondDriverAssignments.json()
    assert.deepEqual(secondDriverRecords.map((item) => item.id), [secondAssignment.id])
    assert.equal(JSON.stringify(secondDriverRecords).includes('Warehouse fire'), false)
    assert.equal((await request(
      runtime.baseUrl,
      `/driver/assignments/${secondAssignment.id}/status`,
      'driver1',
      'PATCH',
      { status: 'ACCEPTED' },
    )).status, 404)

    const invalidTransition = await request(
      runtime.baseUrl,
      `/driver/assignments/${assigned.id}/status`,
      'driver1',
      'PATCH',
      { status: 'ARRIVED' },
    )
    assert.equal(invalidTransition.status, 409)

    let status = 'ASSIGNED'
    for (const next of ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'COMPLETED']) {
      const response = await request(
        runtime.baseUrl,
        `/driver/assignments/${assigned.id}/status`,
        'driver1',
        'PATCH',
        { status: next },
      )
      assert.equal(response.status, 200)
      const updated = await response.json()
      assert.equal(updated.status, next)
      const history = runtime.db.prepare(`
        SELECT previous_status, next_status, changed_by
        FROM rescue_assignment_history
        WHERE assignment_id = ? ORDER BY changed_at, rowid
      `).all(assigned.id)
      assert.ok(history.some((item) => item.previous_status === status && item.next_status === next && item.changed_by === 'driver-1'))
      status = next
    }
    assert.equal(runtime.db.prepare('SELECT status FROM vehicles WHERE id = ?').get('VEH-1').status, 'Available')

    const deliveredTo = []
    const subscriber = (role, id) => {
      const writes = []
      return {
        role,
        id,
        writes,
        response: {
          writableEnded: false,
          destroyed: false,
          write(value) { writes.push(value) },
        },
      }
    }
    const dispatcher = subscriber('DISASTER_AUTHORITY', 'dispatcher-1')
    const assignedDriver = subscriber('RESCUE_OPERATOR', 'driver-1')
    const otherDriver = subscriber('RESCUE_OPERATOR', 'driver-2')
    runtime.eventHub.subscribe(dispatcher.response, { id: dispatcher.id, role: dispatcher.role })
    runtime.eventHub.subscribe(assignedDriver.response, { id: assignedDriver.id, role: assignedDriver.role })
    runtime.eventHub.subscribe(otherDriver.response, { id: otherDriver.id, role: otherDriver.role })
    runtime.eventHub.publish({ ...assigned, status: 'ACCEPTED' })
    deliveredTo.push(dispatcher.writes.length, assignedDriver.writes.length, otherDriver.writes.length)
    assert.deepEqual(deliveredTo, [1, 1, 0])
  } finally {
    await runtime.close()
  }
})

test('driver listing reveals only approved rescue operators to dispatchers', async () => {
  const runtime = await startServer()
  try {
    const response = await request(runtime.baseUrl, '/dispatch/drivers', 'dispatcher')
    assert.equal(response.status, 200)
    const drivers = await response.json()
    assert.deepEqual(drivers.map((driver) => driver.id).sort(), ['driver-1', 'driver-2'])
    assert.equal((await request(runtime.baseUrl, '/dispatch/drivers', 'driver1')).status, 403)
  } finally {
    await runtime.close()
  }
})
