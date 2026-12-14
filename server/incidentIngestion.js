import { randomUUID } from 'node:crypto'
import { extractEmergencyDetails } from './transcriptAnalysis.js'

const validSourceTypes = new Set(['CALL', 'SMS', 'REPORT'])
const maxContentLength = 100_000

const invalid = (message) => {
  const error = new Error(message)
  error.statusCode = 400
  return error
}

export const validateIncidentEvent = (event) => {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    throw invalid('An event object is required.')
  }
  if (!validSourceTypes.has(event.sourceType)) {
    throw invalid('Source type must be CALL, SMS, or REPORT.')
  }
  if (typeof event.idempotencyKey !== 'string' || !event.idempotencyKey.trim() || event.idempotencyKey.length > 200) {
    throw invalid('A non-empty idempotency key of at most 200 characters is required.')
  }
  if (typeof event.content !== 'string' || !event.content.trim() || event.content.length > maxContentLength) {
    throw invalid('Event content is required and must be no longer than 100,000 characters.')
  }
  if (typeof event.createdBy !== 'string' || !event.createdBy.trim()) {
    throw invalid('An authenticated event creator is required.')
  }
  if (typeof event.simulated !== 'boolean') {
    throw invalid('The simulated flag must be specified.')
  }

  const location = event.location === undefined ? 'Unknown' : event.location
  if (typeof location !== 'string' || location.trim().length > 200) {
    throw invalid('Location must be text no longer than 200 characters.')
  }

  const hasLatitude = event.latitude !== undefined && event.latitude !== null
  const hasLongitude = event.longitude !== undefined && event.longitude !== null
  if (hasLatitude !== hasLongitude) {
    throw invalid('Latitude and longitude must be provided together.')
  }
  if (hasLatitude && (
    typeof event.latitude !== 'number'
    || !Number.isFinite(event.latitude)
    || event.latitude < -90
    || event.latitude > 90
    || typeof event.longitude !== 'number'
    || !Number.isFinite(event.longitude)
    || event.longitude < -180
    || event.longitude > 180
  )) {
    throw invalid('Coordinates must be valid latitude and longitude values.')
  }

  const receivedAt = event.receivedAt ?? new Date().toISOString()
  if (typeof receivedAt !== 'string' || !Number.isFinite(Date.parse(receivedAt))) {
    throw invalid('A valid event timestamp is required.')
  }

  return {
    id: randomUUID(),
    idempotencyKey: event.idempotencyKey.trim(),
    sourceType: event.sourceType,
    content: event.content.trim(),
    location: location.trim() || 'Unknown',
    latitude: hasLatitude ? event.latitude : null,
    longitude: hasLongitude ? event.longitude : null,
    receivedAt: new Date(receivedAt).toISOString(),
    simulated: event.simulated,
    createdBy: event.createdBy.trim(),
    createdAt: new Date().toISOString(),
  }
}

const normalizeIngestedEvent = (row) => ({
  id: row.id,
  idempotencyKey: row.idempotency_key,
  sourceType: row.source_type,
  content: row.content,
  location: row.reported_location,
  latitude: row.latitude,
  longitude: row.longitude,
  receivedAt: row.received_at,
  simulated: Boolean(row.is_simulated),
  createdBy: row.created_by,
  processingStatus: row.processing_status,
  emergencyCategory: row.emergency_category,
  severity: row.severity,
  peopleAffected: row.people_affected,
  extractedDetails: row.extracted_details ? JSON.parse(row.extracted_details) : null,
  verificationStatus: row.verification_status ?? 'UNVERIFIED',
  verifiedBy: row.verified_by ?? null,
  verifiedAt: row.verified_at ?? null,
  verificationSource: row.verification_source ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

export const listIngestedEvents = (db, limit = 100) => {
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 200) : 100
  return db.prepare(`
    SELECT * FROM ingested_events
    ORDER BY received_at DESC, created_at DESC
    LIMIT ?
  `).all(safeLimit).map(normalizeIngestedEvent)
}

export const ingestIncidentEvent = (db, input) => {
  const event = validateIncidentEvent(input)
  const insert = db.prepare(`
    INSERT INTO ingested_events (
      id, idempotency_key, source_type, content, reported_location, latitude,
      longitude, received_at, is_simulated, created_by, processing_status,
      created_at, updated_at
    ) VALUES (
      @id, @idempotencyKey, @sourceType, @content, @location, @latitude,
      @longitude, @receivedAt, @simulated, @createdBy, 'PENDING',
      @createdAt, @createdAt
    )
    ON CONFLICT(idempotency_key) DO NOTHING
  `).run({ ...event, simulated: event.simulated ? 1 : 0 })

  if (insert.changes === 0) {
    const existing = db.prepare('SELECT * FROM ingested_events WHERE idempotency_key = ?').get(event.idempotencyKey)
    return { event: normalizeIngestedEvent(existing), duplicate: true }
  }

  try {
    const extracted = extractEmergencyDetails(event.content)
    const details = {
      ...extracted,
      reportedLocation: event.location === 'Unknown' ? extracted.reportedLocation : event.location,
    }
    const updatedAt = new Date().toISOString()
    db.prepare(`
      UPDATE ingested_events
      SET reported_location = ?, emergency_category = ?, severity = ?,
        people_affected = ?, extracted_details = ?, processing_status = 'COMPLETED',
        updated_at = ?
      WHERE id = ?
    `).run(
      details.reportedLocation,
      details.emergencyCategory,
      details.severity,
      details.peopleAffected,
      JSON.stringify(details),
      updatedAt,
      event.id,
    )
  } catch (error) {
    db.prepare(`
      UPDATE ingested_events
      SET processing_status = 'FAILED', updated_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), event.id)
    throw error
  }

  const row = db.prepare('SELECT * FROM ingested_events WHERE id = ?').get(event.id)
  return { event: normalizeIngestedEvent(row), duplicate: false }
}

export const setIncidentVerification = (db, eventId, status, userId) => {
  if (status !== 'VERIFIED' && status !== 'UNVERIFIED') {
    throw invalid('Verification status must be VERIFIED or UNVERIFIED.')
  }
  if (typeof eventId !== 'string' || !eventId.trim()) {
    throw invalid('An incident event ID is required.')
  }
  if (typeof userId !== 'string' || !userId.trim()) {
    throw invalid('An authenticated verifier is required.')
  }

  const verified = status === 'VERIFIED'
  const updatedAt = new Date().toISOString()
  const result = db.prepare(`
    UPDATE ingested_events
    SET verification_status = ?, verified_by = ?, verified_at = ?, verification_source = ?, updated_at = ?
    WHERE id = ?
  `).run(status, verified ? userId : null, verified ? updatedAt : null, verified ? 'MANUAL' : null, updatedAt, eventId)
  if (result.changes === 0) return null

  return normalizeIngestedEvent(db.prepare('SELECT * FROM ingested_events WHERE id = ?').get(eventId))
}

export const autoVerifySimulatedEvents = (db, userId) => {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw invalid('An authenticated verifier is required.')
  }

  const verifiedAt = new Date().toISOString()
  const update = db.prepare(`
    UPDATE ingested_events
    SET verification_status = 'VERIFIED', verified_by = ?, verified_at = ?,
      verification_source = 'DEVELOPMENT_AUTO', updated_at = ?
    WHERE is_simulated = 1
      AND idempotency_key GLOB 'development-simulation:*'
      AND source_type IN ('CALL', 'SMS', 'REPORT')
      AND content GLOB 'SIMULATED TEST*'
      AND reported_location GLOB 'SYNTHETIC TEST LOCATION*'
      AND verification_status = 'UNVERIFIED'
    RETURNING *
  `)
  const persistAndRead = db.transaction(() => (
    update.all(userId.trim(), verifiedAt, verifiedAt).map(normalizeIngestedEvent)
  ))

  return persistAndRead()
}
