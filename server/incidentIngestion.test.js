import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import Database from 'better-sqlite3'
import { ingestIncidentEvent, listIngestedEvents, setIncidentVerification } from './incidentIngestion.js'
import { runMigrations } from './migrate.js'

const createTestDatabase = () => {
  const db = new Database(':memory:')
  runMigrations(db)
  return db
}

const validEvent = (overrides = {}) => ({
  idempotencyKey: 'test-event-1',
  sourceType: 'CALL',
  content: 'Flooding reported at Riverside Ward. Two people are trapped and need rescue assistance.',
  location: 'Riverside Ward',
  latitude: 14.45,
  longitude: 79.98,
  receivedAt: '2026-10-13T10:00:00.000Z',
  simulated: true,
  createdBy: 'approved-user-1',
  ...overrides,
})

test('persists original event and analyzed classification', () => {
  const db = createTestDatabase()
  try {
    const result = ingestIncidentEvent(db, validEvent())
    assert.equal(result.duplicate, false)
    assert.equal(result.event.processingStatus, 'COMPLETED')
    assert.equal(result.event.sourceType, 'CALL')
    assert.equal(result.event.emergencyCategory, 'Flood')
    assert.equal(result.event.severity, 'Critical')
    assert.equal(result.event.peopleAffected, 2)
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 1)
    assert.equal(listIngestedEvents(db).length, 1)
  } finally {
    db.close()
  }
})

test('retains ingested events and analysis after reopening the SQLite database', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'incident-ingestion-'))
  const databasePath = path.join(directory, 'incidents.sqlite')
  let db = new Database(databasePath)
  try {
    runMigrations(db)
    const inserted = ingestIncidentEvent(db, validEvent())
    db.close()

    db = new Database(databasePath)
    runMigrations(db)
    const persisted = listIngestedEvents(db)

    assert.equal(persisted.length, 1)
    assert.equal(persisted[0].id, inserted.event.id)
    assert.equal(persisted[0].processingStatus, 'COMPLETED')
    assert.equal(persisted[0].emergencyCategory, 'Flood')
    assert.equal(persisted[0].severity, 'Critical')
    assert.equal(persisted[0].peopleAffected, 2)
  } finally {
    if (db.open) db.close()
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('verification migration preserves pre-existing ingested events', () => {
  const db = new Database(':memory:')
  try {
    db.exec(fs.readFileSync(new URL('./migrations/0001_incident_ingestion.sql', import.meta.url), 'utf8'))
    db.exec(`
      CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations (version, applied_at)
      VALUES ('0001_incident_ingestion.sql', '2026-10-13T10:00:00.000Z');
      INSERT INTO ingested_events (
        id, idempotency_key, source_type, content, reported_location, received_at,
        is_simulated, created_by, processing_status, created_at, updated_at
      ) VALUES (
        'preserved-event', 'preserved-key', 'REPORT', 'Existing report', 'Unknown',
        '2026-10-13T10:00:00.000Z', 1, 'approved-user-1', 'COMPLETED',
        '2026-10-13T10:00:00.000Z', '2026-10-13T10:00:00.000Z'
      );
    `)
    runMigrations(db)
    const preserved = db.prepare('SELECT id, content, verification_status FROM ingested_events').get()
    assert.deepEqual(preserved, {
      id: 'preserved-event',
      content: 'Existing report',
      verification_status: 'UNVERIFIED',
    })
  } finally {
    db.close()
  }
})

test('rejects invalid source, content, timestamps, and partial or invalid coordinates', () => {
  const db = createTestDatabase()
  try {
    for (const overrides of [
      { sourceType: 'EMAIL' },
      { content: '   ' },
      { receivedAt: 'not-a-date' },
      { latitude: 14.45, longitude: null },
      { latitude: 91, longitude: 79.98 },
    ]) {
      assert.throws(() => ingestIncidentEvent(db, validEvent(overrides)), { statusCode: 400 })
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 0)
  } finally {
    db.close()
  }
})

test('returns the original event for duplicate idempotency keys without inserting again', () => {
  const db = createTestDatabase()
  try {
    const first = ingestIncidentEvent(db, validEvent())
    const duplicate = ingestIncidentEvent(db, validEvent({
      content: 'Different retry content must not replace the first persisted event.',
      location: 'Different location',
    }))
    assert.equal(duplicate.duplicate, true)
    assert.equal(duplicate.event.id, first.event.id)
    assert.equal(duplicate.event.content, first.event.content)
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 1)
  } finally {
    db.close()
  }
})

test('persists verification status and verifier, and rejects unsupported values', () => {
  const db = createTestDatabase()
  try {
    const event = ingestIncidentEvent(db, validEvent()).event
    assert.equal(event.verificationStatus, 'UNVERIFIED')

    const verified = setIncidentVerification(db, event.id, 'VERIFIED', 'reviewer-1')
    assert.equal(verified.verificationStatus, 'VERIFIED')
    assert.equal(verified.verifiedBy, 'reviewer-1')
    assert.ok(verified.verifiedAt)
    assert.equal(setIncidentVerification(db, event.id, 'UNVERIFIED', 'reviewer-1').verifiedBy, null)
    assert.equal(setIncidentVerification(db, 'missing', 'VERIFIED', 'reviewer-1'), null)
    assert.throws(() => setIncidentVerification(db, event.id, 'INVALID', 'reviewer-1'), { statusCode: 400 })
  } finally {
    db.close()
  }
})

test('preserves explicitly supplied location and coordinates without inferring coordinates', () => {
  const db = createTestDatabase()
  try {
    const located = ingestIncidentEvent(db, validEvent({
      idempotencyKey: 'located',
      location: 'Operator selected: East Ward',
      latitude: 14.5,
      longitude: 80,
    })).event
    const unresolved = ingestIncidentEvent(db, validEvent({
      idempotencyKey: 'unresolved',
      location: 'Unknown',
      latitude: undefined,
      longitude: undefined,
    })).event

    assert.equal(located.location, 'Operator selected: East Ward')
    assert.deepEqual([located.latitude, located.longitude], [14.5, 80])
    assert.equal(unresolved.latitude, null)
    assert.equal(unresolved.longitude, null)
    assert.equal(unresolved.extractedDetails.reportedLocation, 'Riverside Ward')
  } finally {
    db.close()
  }
})

test('classifies SMS and report events through the existing analysis rules', () => {
  const db = createTestDatabase()
  try {
    const sms = ingestIncidentEvent(db, validEvent({
      idempotencyKey: 'sms',
      sourceType: 'SMS',
      content: 'Road accident near Central Bridge. Five people are stranded and need assistance.',
    })).event
    const report = ingestIncidentEvent(db, validEvent({
      idempotencyKey: 'report',
      sourceType: 'REPORT',
      content: 'Building collapse at Hill Street. Three people are injured.',
    })).event

    assert.equal(sms.emergencyCategory, 'Road accident')
    assert.equal(sms.severity, 'Medium')
    assert.equal(sms.peopleAffected, 5)
    assert.equal(report.emergencyCategory, 'Collapse')
    assert.equal(report.severity, 'Critical')
    assert.equal(report.peopleAffected, 3)
  } finally {
    db.close()
  }
})
