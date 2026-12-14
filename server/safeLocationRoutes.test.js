import assert from 'node:assert/strict'
import test from 'node:test'
import Database from 'better-sqlite3'
import express from 'express'
import { createRequireApprovedPersonnel } from './approvedPersonnel.js'
import { runMigrations } from './migrate.js'
import { createSafeLocationRouter } from './safeLocationRoutes.js'

const profiles = {
  authority: { id: 'authority-1', role: 'DISASTER_AUTHORITY', authorization_status: 'APPROVED' },
  super: { id: 'super-1', role: 'SUPER_ADMIN', authorization_status: 'APPROVED' },
  analyst: { id: 'analyst-1', role: 'ANALYST', authorization_status: 'APPROVED' },
  pending: { id: 'pending-1', role: 'DISASTER_AUTHORITY', authorization_status: 'PENDING' },
}

const createSupabaseStub = () => ({
  auth: {
    getUser: async (token) => profiles[token]
      ? { data: { user: { id: profiles[token].id } }, error: null }
      : { data: { user: null }, error: new Error('Invalid token') },
  },
  from: () => ({
    select: () => ({
      eq: (_column, userId) => ({
        maybeSingle: async () => ({
          data: Object.values(profiles).find((profile) => profile.id === userId) ?? null,
          error: null,
        }),
      }),
    }),
  }),
})

const startServer = async () => {
  const db = new Database(':memory:')
  runMigrations(db)
  const app = express()
  app.use(express.json())
  app.use('/api', createSafeLocationRouter({
    db,
    requireApprovedPersonnel: createRequireApprovedPersonnel(createSupabaseStub(), new Set([
      'SUPER_ADMIN', 'DISASTER_AUTHORITY', 'ANALYST',
    ])),
  }))
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  return {
    db,
    baseUrl: `http://127.0.0.1:${server.address().port}/api`,
    close: async () => {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
      db.close()
    },
  }
}

const request = (baseUrl, path, { token, method = 'GET', body } = {}) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  },
  ...(body ? { body: JSON.stringify(body) } : {}),
})

const shelter = {
  name: 'Community Hall North',
  type: 'SHELTER',
  address: 'North district, Main Road',
  description: 'Public community shelter',
  services: ['Water', 'First aid'],
  capacity: 120,
  operationalStatus: 'OPEN',
  latitude: 14.45,
  longitude: 79.98,
}

test('public safe-place endpoint is unauthenticated and returns only approved public-safe fields', async () => {
  const runtime = await startServer()
  try {
    const create = await request(runtime.baseUrl, '/authority/safe-locations', {
      token: 'authority',
      method: 'POST',
      body: shelter,
    })
    assert.equal(create.status, 201)
    const created = await create.json()
    assert.equal(created.verificationStatus, 'UNVERIFIED')

    const beforeVerification = await request(runtime.baseUrl, '/public/safe-locations')
    assert.equal(beforeVerification.status, 200)
    assert.deepEqual(await beforeVerification.json(), [])
    assert.equal(
      new URL(`${runtime.baseUrl}/public/safe-locations`).pathname,
      '/api/public/safe-locations',
    )
    const unknownLocation = await request(runtime.baseUrl, '/authority/safe-locations/missing/verify', {
      token: 'authority',
      method: 'POST',
    })
    assert.equal(unknownLocation.status, 404)
    assert.deepEqual(await unknownLocation.json(), { error: 'Safe location not found.' })

    assert.equal((await request(runtime.baseUrl, `/authority/safe-locations/${created.id}/verify`, {
      token: 'authority',
      method: 'POST',
    })).status, 200)

    const publicResponse = await request(runtime.baseUrl, '/public/safe-locations')
    assert.equal(publicResponse.status, 200)
    const publicLocations = await publicResponse.json()
    assert.equal(publicLocations.length, 1)
    assert.deepEqual(Object.keys(publicLocations[0]).sort(), [
      'address', 'capacity', 'confirmedSafeDestination', 'description', 'id', 'isActive',
      'isStale', 'lastUpdatedAt', 'latitude', 'longitude', 'name', 'operationalStatus',
      'services', 'type', 'verificationStatus', 'verifiedAt',
    ].sort())
    assert.equal(publicLocations[0].confirmedSafeDestination, true)
    assert.equal(JSON.stringify(publicLocations).includes('authority-1'), false)
    assert.equal(JSON.stringify(publicLocations).includes('transcript'), false)
    assert.equal(JSON.stringify(publicLocations).includes('token'), false)
  } finally {
    await runtime.close()
  }
})

test('coordinate validation rejects invalid and placeholder locations before persistence', async () => {
  const runtime = await startServer()
  try {
    for (const coordinates of [
      { latitude: 91, longitude: 79 },
      { latitude: 14, longitude: -181 },
      { latitude: 0, longitude: 0 },
      { latitude: '14.4', longitude: 79 },
    ]) {
      const response = await request(runtime.baseUrl, '/authority/safe-locations', {
        token: 'authority',
        method: 'POST',
        body: { ...shelter, ...coordinates },
      })
      assert.equal(response.status, 400)
    }
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM safe_locations').get().count, 0)
  } finally {
    await runtime.close()
  }
})

test('authority authorization, verification reset on edit, deactivation, and stale warnings are enforced', async () => {
  const runtime = await startServer()
  try {
    assert.equal((await request(runtime.baseUrl, '/authority/safe-locations')).status, 401)
    assert.equal((await request(runtime.baseUrl, '/authority/safe-locations', { token: 'analyst' })).status, 403)
    assert.equal((await request(runtime.baseUrl, '/authority/safe-locations', { token: 'pending' })).status, 403)

    const create = await request(runtime.baseUrl, '/authority/safe-locations', {
      token: 'authority',
      method: 'POST',
      body: shelter,
    })
    const location = await create.json()

    const verify = await request(runtime.baseUrl, `/authority/safe-locations/${location.id}/verify`, {
      token: 'authority',
      method: 'POST',
    })
    assert.equal((await verify.json()).confirmedSafeDestination, true)

    const edit = await request(runtime.baseUrl, `/authority/safe-locations/${location.id}`, {
      token: 'authority',
      method: 'PATCH',
      body: { description: 'Updated occupancy and services' },
    })
    const edited = await edit.json()
    assert.equal(edited.verificationStatus, 'UNVERIFIED')
    assert.equal(edited.confirmedSafeDestination, false)
    assert.deepEqual(await (await request(runtime.baseUrl, '/public/safe-locations')).json(), [])

    await request(runtime.baseUrl, `/authority/safe-locations/${location.id}/verify`, {
      token: 'authority',
      method: 'POST',
    })
    runtime.db.prepare('UPDATE safe_locations SET updated_at = ? WHERE id = ?')
      .run(new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(), location.id)
    const stale = (await (await request(runtime.baseUrl, '/public/safe-locations')).json())[0]
    assert.equal(stale.isStale, true)
    assert.equal(stale.confirmedSafeDestination, false)

    const inactiveVerification = await request(runtime.baseUrl, `/authority/safe-locations/${location.id}/deactivate`, {
      token: 'authority',
      method: 'POST',
    })
    assert.equal((await inactiveVerification.json()).isActive, false)
    assert.deepEqual(await (await request(runtime.baseUrl, '/public/safe-locations')).json(), [])
    assert.deepEqual(
      runtime.db.prepare('SELECT action FROM safe_location_history WHERE safe_location_id = ? ORDER BY changed_at, rowid')
        .all(location.id).map((entry) => entry.action),
      ['CREATED', 'VERIFIED', 'UPDATED', 'VERIFIED', 'DEACTIVATED'],
    )
  } finally {
    await runtime.close()
  }
})

test('inactive safe locations cannot be verified or exposed publicly', async () => {
  const runtime = await startServer()
  try {
    const location = await (await request(runtime.baseUrl, '/authority/safe-locations', {
      token: 'authority',
      method: 'POST',
      body: shelter,
    })).json()
    await request(runtime.baseUrl, `/authority/safe-locations/${location.id}/deactivate`, {
      token: 'authority',
      method: 'POST',
    })
    const verify = await request(runtime.baseUrl, `/authority/safe-locations/${location.id}/verify`, {
      token: 'authority',
      method: 'POST',
    })
    assert.equal(verify.status, 409)
    assert.deepEqual(await (await request(runtime.baseUrl, '/public/safe-locations')).json(), [])
  } finally {
    await runtime.close()
  }
})
