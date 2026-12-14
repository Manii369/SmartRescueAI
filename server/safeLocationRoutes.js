import { randomUUID } from 'node:crypto'
import { Router } from 'express'

const authorityRoles = new Set(['SUPER_ADMIN', 'DISASTER_AUTHORITY'])
const locationTypes = new Set(['SHELTER', 'HOSPITAL', 'ASSEMBLY_POINT'])
const operationalStatuses = new Set(['OPEN', 'LIMITED', 'FULL', 'CLOSED', 'UNKNOWN'])
const staleAfterMs = 30 * 24 * 60 * 60 * 1000

const invalid = (message) => {
  const error = new Error(message)
  error.statusCode = 400
  return error
}

const validateCoordinates = (latitude, longitude) => {
  if (
    typeof latitude !== 'number' || !Number.isFinite(latitude)
    || latitude < -90 || latitude > 90
    || typeof longitude !== 'number' || !Number.isFinite(longitude)
    || longitude < -180 || longitude > 180
    || (latitude === 0 && longitude === 0)
  ) {
    throw invalid('Valid, non-placeholder latitude and longitude coordinates are required.')
  }
}

const validateText = (value, field, maxLength, { required = false } = {}) => {
  if (typeof value !== 'string' || value.trim().length > maxLength || (required && !value.trim())) {
    throw invalid(`${field} must be ${required ? 'non-empty text' : 'text'} no longer than ${maxLength} characters.`)
  }
  return value.trim()
}

const validateServices = (services) => {
  if (!Array.isArray(services) || services.length > 30) {
    throw invalid('Services must be a list of at most 30 text entries.')
  }
  return services.map((service) => validateText(service, 'Each service', 100, { required: true }))
}

const validateCapacity = (capacity) => {
  if (capacity === null || capacity === undefined || capacity === '') return null
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 1_000_000) {
    throw invalid('Capacity must be a whole number from 0 to 1,000,000.')
  }
  return capacity
}

const normalize = (row, { stale = false } = {}) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  address: row.address,
  description: row.description,
  services: JSON.parse(row.services || '[]'),
  capacity: row.capacity === null ? null : Number(row.capacity),
  operationalStatus: row.operational_status,
  latitude: Number(row.latitude),
  longitude: Number(row.longitude),
  isActive: Boolean(row.is_active),
  verificationStatus: row.verification_status,
  verifiedAt: row.verified_at,
  lastUpdatedAt: row.updated_at,
  isStale: stale,
  confirmedSafeDestination: row.verification_status === 'VERIFIED'
    && Boolean(row.is_active)
    && ['OPEN', 'LIMITED'].includes(row.operational_status)
    && !stale
    && Number.isFinite(Number(row.latitude))
    && Number.isFinite(Number(row.longitude))
    && !(Number(row.latitude) === 0 && Number(row.longitude) === 0),
})

const addHistory = (db, locationId, action, userId, timestamp) => {
  db.prepare(`
    INSERT INTO safe_location_history (id, safe_location_id, action, changed_by, changed_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(randomUUID(), locationId, action, userId, timestamp)
}

export const createSafeLocationRouter = ({ db, requireApprovedPersonnel }) => {
  const router = Router()
  const requireAuthority = (req, res, next) => {
    if (!authorityRoles.has(req.authorizedUser.role)) {
      res.status(403).json({ error: 'Approved authority access is required to manage safe locations.' })
      return
    }
    next()
  }

  router.get('/public/safe-locations', (_req, res) => {
    const rows = db.prepare(`
      SELECT * FROM safe_locations
      WHERE verification_status = 'VERIFIED' AND is_active = 1
        AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
        AND NOT (latitude = 0 AND longitude = 0)
      ORDER BY name COLLATE NOCASE
    `).all()
    const now = Date.now()
    res.json(rows.map((row) => {
      const updated = Date.parse(row.updated_at)
      const stale = !Number.isFinite(updated) || now - updated > staleAfterMs
      return normalize(row, { stale })
    }))
  })

  router.get('/authority/safe-locations', requireApprovedPersonnel, requireAuthority, (_req, res) => {
    const rows = db.prepare('SELECT * FROM safe_locations ORDER BY updated_at DESC').all()
    res.json(rows.map((row) => normalize(row, {
      stale: !Number.isFinite(Date.parse(row.updated_at)) || Date.now() - Date.parse(row.updated_at) > staleAfterMs,
    })))
  })

  router.post('/authority/safe-locations', requireApprovedPersonnel, requireAuthority, (req, res) => {
    try {
      const input = req.body ?? {}
      if (!locationTypes.has(input.type)) throw invalid('Location type must be SHELTER, HOSPITAL, or ASSEMBLY_POINT.')
      if (input.operationalStatus !== undefined && !operationalStatuses.has(input.operationalStatus)) {
        throw invalid('Unsupported operational status.')
      }
      validateCoordinates(input.latitude, input.longitude)
      const location = {
        id: randomUUID(),
        name: validateText(input.name, 'Name', 160, { required: true }),
        type: input.type,
        address: validateText(input.address ?? '', 'Address', 300),
        description: validateText(input.description ?? '', 'Description', 1000),
        services: JSON.stringify(validateServices(input.services ?? [])),
        capacity: validateCapacity(input.capacity),
        operationalStatus: input.operationalStatus ?? 'UNKNOWN',
        latitude: input.latitude,
        longitude: input.longitude,
      }
      const now = new Date().toISOString()
      db.transaction(() => {
        db.prepare(`
          INSERT INTO safe_locations (
            id, name, type, address, description, services, capacity, operational_status,
            latitude, longitude, verification_status, created_by, updated_by, created_at, updated_at
          ) VALUES (
            @id, @name, @type, @address, @description, @services, @capacity, @operationalStatus,
            @latitude, @longitude, 'UNVERIFIED', @userId, @userId, @now, @now
          )
        `).run({ ...location, userId: req.authorizedUser.id, now })
        addHistory(db, location.id, 'CREATED', req.authorizedUser.id, now)
      })()
      res.status(201).json(normalize(db.prepare('SELECT * FROM safe_locations WHERE id = ?').get(location.id)))
    } catch (error) {
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500
      if (status >= 500) console.error('SAFE LOCATION CREATE ERROR:', error instanceof Error ? error.message : 'UNCLASSIFIED')
      res.status(status).json({ error: status === 400 ? error.message : 'The safe location could not be created.' })
    }
  })

  router.patch('/authority/safe-locations/:id', requireApprovedPersonnel, requireAuthority, (req, res) => {
    try {
      const existing = db.prepare('SELECT * FROM safe_locations WHERE id = ?').get(req.params.id)
      if (!existing) {
        res.status(404).json({ error: 'Safe location not found.' })
        return
      }
      const input = req.body ?? {}
      const name = input.name === undefined ? existing.name : validateText(input.name, 'Name', 160, { required: true })
      const type = input.type === undefined ? existing.type : input.type
      const address = input.address === undefined ? existing.address : validateText(input.address, 'Address', 300)
      const description = input.description === undefined ? existing.description : validateText(input.description, 'Description', 1000)
      const services = input.services === undefined ? JSON.parse(existing.services) : validateServices(input.services)
      const capacity = input.capacity === undefined ? existing.capacity : validateCapacity(input.capacity)
      const operationalStatus = input.operationalStatus === undefined ? existing.operational_status : input.operationalStatus
      const latitude = input.latitude === undefined ? Number(existing.latitude) : input.latitude
      const longitude = input.longitude === undefined ? Number(existing.longitude) : input.longitude
      if (!locationTypes.has(type)) throw invalid('Location type must be SHELTER, HOSPITAL, or ASSEMBLY_POINT.')
      if (!operationalStatuses.has(operationalStatus)) throw invalid('Unsupported operational status.')
      validateCoordinates(latitude, longitude)
      const now = new Date().toISOString()
      db.transaction(() => {
        db.prepare(`
          UPDATE safe_locations SET name = ?, type = ?, address = ?, description = ?, services = ?,
            capacity = ?, operational_status = ?, latitude = ?, longitude = ?,
            verification_status = 'UNVERIFIED', verified_by = NULL, verified_at = NULL,
            updated_by = ?, updated_at = ? WHERE id = ?
        `).run(
          name, type, address, description, JSON.stringify(services), capacity,
          operationalStatus, latitude, longitude, req.authorizedUser.id, now, existing.id,
        )
        addHistory(db, existing.id, 'UPDATED', req.authorizedUser.id, now)
      })()
      res.json(normalize(db.prepare('SELECT * FROM safe_locations WHERE id = ?').get(existing.id)))
    } catch (error) {
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500
      if (status >= 500) console.error('SAFE LOCATION UPDATE ERROR:', error instanceof Error ? error.message : 'UNCLASSIFIED')
      res.status(status).json({ error: status === 400 ? error.message : 'The safe location could not be updated.' })
    }
  })

  router.post('/authority/safe-locations/:id/verify', requireApprovedPersonnel, requireAuthority, (req, res) => {
    const existing = db.prepare('SELECT * FROM safe_locations WHERE id = ?').get(req.params.id)
    if (!existing) {
      res.status(404).json({ error: 'Safe location not found.' })
      return
    }
    try {
      validateCoordinates(Number(existing.latitude), Number(existing.longitude))
    } catch (error) {
      res.status(400).json({ error: error.message })
      return
    }
    if (!existing.is_active) {
      res.status(409).json({ error: 'An inactive safe location cannot be verified.' })
      return
    }
    const now = new Date().toISOString()
    db.transaction(() => {
      db.prepare(`
        UPDATE safe_locations SET verification_status = 'VERIFIED', verified_by = ?,
          verified_at = ?, updated_by = ?, updated_at = ? WHERE id = ?
      `).run(req.authorizedUser.id, now, req.authorizedUser.id, now, existing.id)
      addHistory(db, existing.id, 'VERIFIED', req.authorizedUser.id, now)
    })()
    res.json(normalize(db.prepare('SELECT * FROM safe_locations WHERE id = ?').get(existing.id)))
  })

  router.post('/authority/safe-locations/:id/deactivate', requireApprovedPersonnel, requireAuthority, (req, res) => {
    const existing = db.prepare('SELECT id FROM safe_locations WHERE id = ?').get(req.params.id)
    if (!existing) {
      res.status(404).json({ error: 'Safe location not found.' })
      return
    }
    const now = new Date().toISOString()
    db.transaction(() => {
      db.prepare('UPDATE safe_locations SET is_active = 0, updated_by = ?, updated_at = ? WHERE id = ?')
        .run(req.authorizedUser.id, now, existing.id)
      addHistory(db, existing.id, 'DEACTIVATED', req.authorizedUser.id, now)
    })()
    res.json(normalize(db.prepare('SELECT * FROM safe_locations WHERE id = ?').get(existing.id)))
  })

  return router
}
