import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { recommendRescueTeams } from './rescueTeamRecommendations.js'

const dispatcherRoles = new Set(['SUPER_ADMIN', 'DISASTER_AUTHORITY', 'POLICE', 'FIRE'])
const driverTransitions = {
  ASSIGNED: 'ACCEPTED',
  ACCEPTED: 'EN_ROUTE',
  EN_ROUTE: 'ARRIVED',
  ARRIVED: 'COMPLETED',
}

const toIncident = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  severity: row.severity,
  location: row.location,
  coordinates: JSON.parse(row.coordinates || '{}'),
  affectedPeople: Number(row.affected_people),
  status: row.status,
})

const toVehicle = (row) => ({
  id: row.id,
  team: row.team,
  type: row.type,
  status: row.status,
  location: row.location,
  coordinates: JSON.parse(row.coordinates || '{}'),
  assignedIncident: row.assigned_incident,
})

const toAssignment = (row) => ({
  id: row.id,
  incidentId: row.incident_id,
  vehicleId: row.vehicle_id,
  teamName: row.team_name,
  driverUserId: row.driver_user_id,
  status: row.status,
  rationale: JSON.parse(row.rationale),
  recommendedBy: row.recommended_by,
  assignedBy: row.assigned_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const toDriverAssignment = (row) => ({
  ...toAssignment(row),
  incident: {
    id: row.incident_id,
    name: row.incident_name,
    type: row.incident_type,
    severity: row.incident_severity,
    location: row.incident_location,
    coordinates: JSON.parse(row.incident_coordinates || '{}'),
    affectedPeople: Number(row.incident_affected_people),
  },
  vehicle: {
    id: row.vehicle_id,
    type: row.vehicle_type,
    team: row.team_name,
    destination: row.vehicle_destination,
    journeyStatus: row.vehicle_journey_status,
  },
  routeGuidance: {
    status: 'UNAVAILABLE',
    message: 'Route guidance is unavailable; no routing provider is configured.',
  },
})

const dispatcherAssignments = (db) => db.prepare(`
  SELECT * FROM rescue_assignments ORDER BY created_at DESC
`).all().map(toAssignment)

const driverAssignments = (db, driverUserId) => db.prepare(`
  SELECT a.*, i.name AS incident_name, i.type AS incident_type,
    i.severity AS incident_severity, i.location AS incident_location,
    i.coordinates AS incident_coordinates, i.affected_people AS incident_affected_people,
    v.type AS vehicle_type, v.destination AS vehicle_destination,
    v.journey_status AS vehicle_journey_status
  FROM rescue_assignments a
  JOIN incidents i ON i.id = a.incident_id
  JOIN vehicles v ON v.id = a.vehicle_id
  WHERE a.driver_user_id = ?
  ORDER BY a.created_at DESC
`).all(driverUserId).map(toDriverAssignment)

export const createRescueAssignmentEventHub = () => {
  const subscribers = new Set()
  return {
    subscribe(response, authorizedUser) {
      const subscriber = { response, userId: authorizedUser.id, role: authorizedUser.role }
      subscribers.add(subscriber)
      return () => subscribers.delete(subscriber)
    },
    publish(assignment) {
      const payload = JSON.stringify(assignment)
      for (const subscriber of subscribers) {
        if (
          subscriber.role !== 'RESCUE_OPERATOR'
          || subscriber.userId === assignment.driverUserId
        ) {
          if (!subscriber.response.writableEnded && !subscriber.response.destroyed) {
            try {
              subscriber.response.write(`event: assignment\ndata: ${payload}\n\n`)
            } catch {
              subscribers.delete(subscriber)
            }
          } else {
            subscribers.delete(subscriber)
          }
        }
      }
    },
  }
}

export const createRescueAssignmentRouter = ({
  db,
  requireApprovedPersonnel,
  supabaseAdmin,
  eventHub,
}) => {
  const router = Router()
  const requireDispatch = (req, res, next) => {
    if (!dispatcherRoles.has(req.authorizedUser.role)) {
      res.status(403).json({ error: 'Approved dispatcher access is required.' })
      return
    }
    next()
  }
  const requireDriver = (req, res, next) => {
    if (req.authorizedUser.role !== 'RESCUE_OPERATOR') {
      res.status(403).json({ error: 'Approved rescue-driver access is required.' })
      return
    }
    next()
  }
  const getApprovedDriver = async (driverUserId) => {
    if (!supabaseAdmin || typeof driverUserId !== 'string' || !driverUserId.trim()) return null
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, role, authorization_status')
      .eq('id', driverUserId.trim())
      .maybeSingle()
    if (error) throw new Error('Unable to verify the selected rescue driver.')
    if (data?.role !== 'RESCUE_OPERATOR' || data.authorization_status !== 'APPROVED') return null
    return data
  }

  router.get('/dispatch/drivers', requireApprovedPersonnel, requireDispatch, async (_req, res) => {
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Driver directory is unavailable because Supabase is not configured.' })
      return
    }
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, designation, district')
      .eq('role', 'RESCUE_OPERATOR')
      .eq('authorization_status', 'APPROVED')
    if (error) {
      console.error('RESCUE DRIVER DIRECTORY ERROR:', error.message)
      res.status(500).json({ error: 'Unable to load approved rescue drivers.' })
      return
    }
    res.json((data ?? []).map(({ id, full_name, designation, district }) => ({
      id,
      name: full_name || designation || 'Approved rescue operator',
      district: district || null,
    })))
  })

  router.get('/dispatch/assignments', requireApprovedPersonnel, requireDispatch, (_req, res) => {
    res.json(dispatcherAssignments(db))
  })

  router.get('/driver/assignments', requireApprovedPersonnel, requireDriver, (req, res) => {
    res.json(driverAssignments(db, req.authorizedUser.id))
  })

  router.get('/assignments/stream', requireApprovedPersonnel, (req, res) => {
    if (!dispatcherRoles.has(req.authorizedUser.role) && req.authorizedUser.role !== 'RESCUE_OPERATOR') {
      res.status(403).json({ error: 'Assignment access is not authorized for this role.' })
      return
    }
    const isDriver = req.authorizedUser.role === 'RESCUE_OPERATOR'
    res.status(200).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders?.()
    res.write('retry: 3000\n\n')
    const unsubscribe = eventHub.subscribe(res, req.authorizedUser)
    const snapshot = isDriver
      ? driverAssignments(db, req.authorizedUser.id)
      : dispatcherAssignments(db)
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`)
    const heartbeat = setInterval(() => {
      if (res.destroyed || res.writableEnded) {
        cleanup()
        return
      }
      try {
        res.write(': keep-alive\n\n')
      } catch {
        cleanup()
      }
    }, 20_000)
    heartbeat.unref?.()
    const cleanup = () => {
      clearInterval(heartbeat)
      unsubscribe()
    }
    res.once('close', cleanup)
    res.once('error', cleanup)
  })

  router.post(
    '/dispatch/recommendations',
    requireApprovedPersonnel,
    requireDispatch,
    (req, res) => {
      const incidentId = typeof req.body?.incidentId === 'string' ? req.body.incidentId.trim() : ''
      if (!incidentId) {
        res.status(400).json({ error: 'An incident ID is required.' })
        return
      }
      const incidentRow = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId)
      if (!incidentRow) {
        res.status(404).json({ error: 'Incident not found.' })
        return
      }
      const incident = toIncident(incidentRow)
      const vehicles = db.prepare('SELECT * FROM vehicles').all().map(toVehicle)
      const currentAssignments = db.prepare(`
        SELECT incident_id AS incidentId, vehicle_id AS vehicleId, status
        FROM rescue_assignments
      `).all()
      const recommendations = recommendRescueTeams({ incident, vehicles, assignments: currentAssignments })
      const now = new Date().toISOString()
      const insert = db.prepare(`
        INSERT INTO rescue_assignments (
          id, incident_id, vehicle_id, team_name, status, rationale, recommended_by,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'RECOMMENDED', ?, ?, ?, ?)
      `)
      const persist = db.transaction(() => recommendations.map((recommendation) => {
        const existing = db.prepare(`
          SELECT * FROM rescue_assignments
          WHERE incident_id = ? AND vehicle_id = ? AND status = 'RECOMMENDED'
        `).get(incidentId, recommendation.vehicleId)
        if (existing) return toAssignment(existing)
        const id = randomUUID()
        insert.run(
          id,
          incidentId,
          recommendation.vehicleId,
          recommendation.teamName,
          JSON.stringify(recommendation.rationale),
          req.authorizedUser.id,
          now,
          now,
        )
        db.prepare(`
          INSERT INTO rescue_assignment_history (id, assignment_id, previous_status, next_status, changed_by, changed_at)
          VALUES (?, ?, NULL, 'RECOMMENDED', ?, ?)
        `).run(randomUUID(), id, req.authorizedUser.id, now)
        return toAssignment(db.prepare('SELECT * FROM rescue_assignments WHERE id = ?').get(id))
      }))
      res.status(201).json({ recommendations: persist() })
    },
  )

  router.post(
    '/dispatch/assignments/:id/assign',
    requireApprovedPersonnel,
    requireDispatch,
    async (req, res) => {
      try {
        const driver = await getApprovedDriver(req.body?.driverUserId)
        if (!driver) {
          res.status(400).json({ error: 'Select an approved rescue operator.' })
          return
        }
        const assignedAt = new Date().toISOString()
        const assign = db.transaction(() => {
          const row = db.prepare('SELECT * FROM rescue_assignments WHERE id = ?').get(req.params.id)
          if (!row) return { error: 'not-found' }
          if (row.status !== 'RECOMMENDED') return { error: 'invalid-status' }
          const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(row.vehicle_id)
          if (!vehicle || vehicle.status !== 'Available' || vehicle.assigned_incident) return { error: 'vehicle-unavailable' }
          const active = db.prepare(`
            SELECT id FROM rescue_assignments WHERE vehicle_id = ?
            AND status IN ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED')
          `).get(row.vehicle_id)
          if (active) return { error: 'vehicle-unavailable' }
          db.prepare(`
            UPDATE rescue_assignments
            SET status = 'ASSIGNED', driver_user_id = ?, assigned_by = ?, updated_at = ?
            WHERE id = ?
          `).run(driver.id, req.authorizedUser.id, assignedAt, row.id)
          db.prepare(`
            INSERT INTO rescue_assignment_history (id, assignment_id, previous_status, next_status, changed_by, changed_at)
            VALUES (?, ?, 'RECOMMENDED', 'ASSIGNED', ?, ?)
          `).run(randomUUID(), row.id, req.authorizedUser.id, assignedAt)
          db.prepare(`
            UPDATE vehicles SET status = 'On Duty', assigned_incident = ?, destination = ?
            WHERE id = ?
          `).run(row.incident_id, db.prepare('SELECT location FROM incidents WHERE id = ?').get(row.incident_id).location, row.vehicle_id)
          return { assignment: toAssignment(db.prepare('SELECT * FROM rescue_assignments WHERE id = ?').get(row.id)) }
        })
        const result = assign()
        if (result.error === 'not-found') {
          res.status(404).json({ error: 'Recommendation not found.' })
          return
        }
        if (result.error === 'invalid-status') {
          res.status(409).json({ error: 'Only a pending recommendation can be assigned.' })
          return
        }
        if (result.error === 'vehicle-unavailable') {
          res.status(409).json({ error: 'The recommended vehicle is no longer available.' })
          return
        }
        eventHub.publish(result.assignment)
        res.json(result.assignment)
      } catch (error) {
        console.error('RESCUE ASSIGNMENT ERROR:', error instanceof Error ? error.message : 'UNCLASSIFIED')
        res.status(500).json({ error: 'The rescue assignment could not be confirmed.' })
      }
    },
  )

  router.patch(
    '/driver/assignments/:id/status',
    requireApprovedPersonnel,
    requireDriver,
    (req, res) => {
      const nextStatus = req.body?.status
      if (!['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'COMPLETED'].includes(nextStatus)) {
        res.status(400).json({ error: 'Unsupported driver assignment status.' })
        return
      }
      const changedAt = new Date().toISOString()
      const transition = db.transaction(() => {
        const row = db.prepare(`
          SELECT * FROM rescue_assignments WHERE id = ? AND driver_user_id = ?
        `).get(req.params.id, req.authorizedUser.id)
        if (!row) return { error: 'not-found' }
        if (driverTransitions[row.status] !== nextStatus) return { error: 'invalid-transition' }
        db.prepare('UPDATE rescue_assignments SET status = ?, updated_at = ? WHERE id = ?')
          .run(nextStatus, changedAt, row.id)
        db.prepare(`
          INSERT INTO rescue_assignment_history (id, assignment_id, previous_status, next_status, changed_by, changed_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(randomUUID(), row.id, row.status, nextStatus, req.authorizedUser.id, changedAt)
        const vehicleStatus = nextStatus === 'COMPLETED'
          ? 'Available'
          : nextStatus === 'EN_ROUTE' || nextStatus === 'ARRIVED'
            ? 'In Use'
            : 'On Duty'
        const journeyStatus = nextStatus === 'COMPLETED'
          ? 'Complete'
          : nextStatus === 'EN_ROUTE' || nextStatus === 'ARRIVED'
            ? 'In Transit'
            : 'Ready'
        db.prepare(`
          UPDATE vehicles SET status = ?, journey_status = ?,
            assigned_incident = ?, destination = ?
          WHERE id = ?
        `).run(
          vehicleStatus,
          journeyStatus,
          nextStatus === 'COMPLETED' ? null : row.incident_id,
          nextStatus === 'COMPLETED'
            ? db.prepare('SELECT location FROM vehicles WHERE id = ?').get(row.vehicle_id).location
            : db.prepare('SELECT location FROM incidents WHERE id = ?').get(row.incident_id).location,
          row.vehicle_id,
        )
        return { assignment: toAssignment(db.prepare('SELECT * FROM rescue_assignments WHERE id = ?').get(row.id)) }
      })
      const result = transition()
      if (result.error === 'not-found') {
        res.status(404).json({ error: 'Assignment not found for this driver.' })
        return
      }
      if (result.error === 'invalid-transition') {
        res.status(409).json({ error: 'That assignment status transition is not allowed.' })
        return
      }
      eventHub.publish(result.assignment)
      res.json(result.assignment)
    },
  )

  return router
}
