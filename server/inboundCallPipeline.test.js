import assert from 'node:assert/strict'
import test from 'node:test'
import { createHmac, randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import express from 'express'
import { createIncidentEventHub } from './incidentEventStream.js'
import { createInboundCallRouter } from './inboundCallPipeline.js'
import { runMigrations } from './migrate.js'
import { analyzeEmergencyTranscript } from './transcriptAnalysis.js'

const secret = 'test-webhook-shared-secret-only'
const approvedRoles = new Set(['DISASTER_AUTHORITY', 'ANALYST', 'RESCUE_OPERATOR'])

const createDatabase = () => {
  const db = new Database(':memory:')
  db.exec(`
    CREATE TABLE transcripts (
      id TEXT PRIMARY KEY,
      transcript_text TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK (source_type IN ('microphone', 'uploaded_audio', 'authorized_call_integration')),
      incident_timestamp TEXT NOT NULL,
      emergency_category TEXT NOT NULL,
      reported_location TEXT NOT NULL,
      severity TEXT NOT NULL,
      processing_status TEXT NOT NULL,
      created_by TEXT NOT NULL,
      incident_reference TEXT,
      extracted_details TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `)
  runMigrations(db)
  return db
}

const jsonSignature = (timestamp, raw) => createHmac('sha256', secret)
  .update(timestamp)
  .update('.')
  .update(raw)
  .digest('hex')

const audioSignature = (timestamp, eventId, callId, audio) => createHmac('sha256', secret)
  .update(timestamp)
  .update('.')
  .update(`${eventId}.${callId}.`)
  .update(audio)
  .digest('hex')

const startServer = async ({ transcribeAudio, isProduction = false } = {}) => {
  const db = createDatabase()
  const eventHub = createIncidentEventHub()
  const app = express()
  app.use(express.json({
    verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer) },
  }))
  app.use('/api', createInboundCallRouter({
    db,
    eventHub,
    webhookSecret: secret,
    providerName: 'test-adapter',
    transcribeAudio,
    isProduction,
    requireApprovedPersonnel: (req, res, next) => {
      const token = req.get('authorization')
      if (!token) {
        res.status(401).json({ error: 'Authentication required.' })
        return
      }
      const role = token === 'Bearer driver-token' ? 'RESCUE_OPERATOR' : 'DISASTER_AUTHORITY'
      if (!approvedRoles.has(role)) {
        res.status(403).json({ error: 'Approved personnel required.' })
        return
      }
      req.authorizedUser = { id: 'approved-test-user', role }
      next()
    },
  }))
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance))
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

const sendWebhook = async (baseUrl, event, { timestamp = String(Math.floor(Date.now() / 1000)), signature } = {}) => {
  const raw = Buffer.from(JSON.stringify(event))
  return fetch(`${baseUrl}/inbound-calls/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Provider-Timestamp': timestamp,
      'X-Provider-Signature': signature ?? jsonSignature(timestamp, raw),
    },
    body: raw,
  })
}

const deliverRecording = (baseUrl, callId, audio, {
  eventId = `recording-${randomUUID()}`,
  filename = 'call.wav',
  timestamp = String(Math.floor(Date.now() / 1000)),
} = {}) => fetch(`${baseUrl}/inbound-calls/${encodeURIComponent(callId)}/recording`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/octet-stream',
    'X-Provider-Timestamp': timestamp,
    'X-Provider-Event-Id': eventId,
    'X-Provider-Signature': audioSignature(timestamp, eventId, callId, audio),
    'X-Audio-Filename': filename,
  },
  body: audio,
})

const getCallStatus = (baseUrl, callId) => fetch(`${baseUrl}/inbound-calls/${encodeURIComponent(callId)}`, {
  headers: { Authorization: 'Bearer approved-token' },
})

const waitForCallStatus = async (baseUrl, callId, expectedStatus) => {
  const deadline = Date.now() + 2000
  while (Date.now() < deadline) {
    const response = await getCallStatus(baseUrl, callId)
    assert.equal(response.status, 200)
    const status = await response.json()
    if (status.transcriptionStatus === expectedStatus) return status
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.fail(`Inbound call did not reach ${expectedStatus}.`)
}

const validWave = () => {
  const wave = Buffer.alloc(12)
  wave.write('RIFF', 0)
  wave.write('WAVE', 8)
  return wave
}

const callEvent = (overrides = {}) => ({
  eventId: `event-${randomUUID()}`,
  callId: `call-${randomUUID()}`,
  eventType: 'call.started',
  occurredAt: new Date().toISOString(),
  language: 'en',
  ...overrides,
})

test('provider webhook signatures are checked independently of user authentication and deliveries deduplicate', async () => {
  const runtime = await startServer()
  try {
    const event = callEvent()
    const raw = Buffer.from(JSON.stringify(event))
    const timestamp = String(Math.floor(Date.now() / 1000))
    const invalid = await sendWebhook(runtime.baseUrl, event, { timestamp, signature: '0'.repeat(64) })
    assert.equal(invalid.status, 401)

    const accepted = await sendWebhook(runtime.baseUrl, event)
    assert.equal(accepted.status, 202)
    assert.deepEqual(await accepted.json(), {
      accepted: true,
      duplicate: false,
      callId: runtime.db.prepare('SELECT id FROM inbound_calls WHERE provider_call_id = ?').get(event.callId).id,
      callStatus: 'IN_PROGRESS',
      transcriptionStatus: 'PENDING',
    })

    const duplicate = await sendWebhook(runtime.baseUrl, event, { timestamp, signature: jsonSignature(timestamp, raw) })
    assert.equal(duplicate.status, 200)
    assert.equal((await duplicate.json()).duplicate, true)
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM inbound_calls').get().count, 1)
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM inbound_call_webhook_events').get().count, 1)

    const expired = await sendWebhook(runtime.baseUrl, callEvent(), {
      timestamp: String(Math.floor(Date.now() / 1000) - 301),
    })
    assert.equal(expired.status, 401)

    const arbitraryUrlField = await sendWebhook(runtime.baseUrl, {
      ...callEvent(),
      recordingUrl: 'https://untrusted.example/recording.wav',
    })
    assert.equal(arbitraryUrlField.status, 400)
  } finally {
    await runtime.close()
  }
})

test('recording delivery validates audio, stores analysis/transcript/incident, retains language, and leaves coordinates unknown', async () => {
  let transcriberCalls = 0
  const runtime = await startServer({
    transcribeAudio: async ({ audio, filename, mimeType, language }) => {
      transcriberCalls += 1
      assert.deepEqual(audio, validWave())
      assert.equal(filename, 'call.wav')
      assert.equal(mimeType, 'audio/wav')
      assert.equal(language, 'en')
      return {
        text: '  Flooding near Riverside Ward. Two people are trapped.  ',
        language: 'en',
        segments: [{ start: 0.25, end: 2.5, text: 'Flooding near Riverside Ward. Two people are trapped.' }],
      }
    },
  })
  try {
    const published = []
    runtime.eventHub.subscribe({
      writableEnded: false,
      destroyed: false,
      write: (value) => published.push(value),
    })
    const event = callEvent({ eventType: 'recording.ready' })
    assert.equal((await sendWebhook(runtime.baseUrl, event)).status, 202)
    const ready = await sendWebhook(runtime.baseUrl, callEvent({
      callId: event.callId,
      eventType: 'recording.ready',
      occurredAt: new Date().toISOString(),
    }))
    assert.equal(ready.status, 202)
    const audio = validWave()
    const response = await deliverRecording(runtime.baseUrl, event.callId, audio, { eventId: 'recording-delivery-1' })
    assert.equal(response.status, 202)
    const result = await response.json()
    assert.equal(result.transcriptionStatus, 'PROCESSING')
    assert.equal(transcriberCalls, 1)

    const status = await waitForCallStatus(runtime.baseUrl, result.callId, 'COMPLETED')
    const call = runtime.db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(status.id)
    assert.equal(call.transcription_status, 'COMPLETED')
    assert.equal(call.language, 'en')
    assert.ok(call.transcript_id)
    const transcript = runtime.db.prepare('SELECT * FROM transcripts WHERE id = ?').get(call.transcript_id)
    assert.equal(transcript.source_type, 'authorized_call_integration')
    assert.equal(transcript.processing_status, 'completed')
    assert.equal(transcript.severity, 'Critical')
    const extracted = JSON.parse(transcript.extracted_details)
    assert.equal(extracted.locationStatus, 'UNGEOCODED')
    assert.equal(extracted.language, 'en')
    assert.deepEqual(extracted.segments, [{ start: 0.25, end: 2.5, text: 'Flooding near Riverside Ward. Two people are trapped.' }])

    const incident = runtime.db.prepare('SELECT * FROM ingested_events WHERE id = ?').get(call.incident_event_id)
    assert.equal(incident.source_type, 'CALL')
    assert.equal(incident.is_simulated, 0)
    assert.equal(incident.reported_location, 'Riverside Ward')
    assert.equal(incident.latitude, null)
    assert.equal(incident.longitude, null)
    assert.equal(incident.verification_status, 'UNVERIFIED')
    assert.equal(published.length, 1)
    assert.match(published[0], /event: incident/)
    assert.ok(published[0].includes(call.incident_event_id))

    const duplicate = await deliverRecording(runtime.baseUrl, event.callId, audio, { eventId: 'recording-delivery-1' })
    assert.equal(duplicate.status, 200)
    assert.equal((await duplicate.json()).duplicate, true)
    assert.equal(transcriberCalls, 1)
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 1)
  } finally {
    await runtime.close()
  }
})

test('invalid audio and transcription failures are explicit and never create successful transcripts', async () => {
  const runtime = await startServer({
    transcribeAudio: async () => { throw Object.assign(new Error('provider detail must not be exposed'), { code: 'PROVIDER_TEST_FAILURE' }) },
  })
  try {
    const event = callEvent()
    assert.equal((await sendWebhook(runtime.baseUrl, event)).status, 202)
    const invalidAudio = await deliverRecording(runtime.baseUrl, event.callId, Buffer.from('not audio'), {
      eventId: 'invalid-audio-event',
      filename: 'not-audio.wav',
    })
    assert.equal(invalidAudio.status, 415)

    const validAudioResponse = await deliverRecording(runtime.baseUrl, event.callId, validWave(), {
      eventId: 'provider-failure-event',
    })
    assert.equal(validAudioResponse.status, 202)
    const failureAccepted = await validAudioResponse.json()
    const failedStatus = await waitForCallStatus(runtime.baseUrl, failureAccepted.callId, 'FAILED')
    assert.equal(failedStatus.failureCode, 'PROVIDER_TEST_FAILURE')
    assert.equal(runtime.db.prepare('SELECT transcription_status FROM inbound_calls').get().transcription_status, 'FAILED')
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM transcripts').get().count, 0)
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 0)

    const emptyRuntime = await startServer({
      transcribeAudio: async () => ({ text: '  ', language: 'en', segments: [] }),
    })
    try {
      const emptyEvent = callEvent()
      assert.equal((await sendWebhook(emptyRuntime.baseUrl, emptyEvent)).status, 202)
      const emptyResponse = await deliverRecording(emptyRuntime.baseUrl, emptyEvent.callId, validWave(), {
        eventId: 'empty-transcript-event',
      })
      assert.equal(emptyResponse.status, 202)
      const accepted = await emptyResponse.json()
      const failed = await waitForCallStatus(emptyRuntime.baseUrl, accepted.callId, 'FAILED')
      assert.equal(failed.failureCode, 'EMPTY_TRANSCRIPT')
      assert.equal(emptyRuntime.db.prepare('SELECT COUNT(*) AS count FROM transcripts').get().count, 0)
      assert.equal(emptyRuntime.db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 0)
    } finally {
      await emptyRuntime.close()
    }
  } finally {
    await runtime.close()
  }
})

test('inbound transcription status is persisted as processing until the provider completes', async () => {
  let releaseTranscriber
  const transcriberGate = new Promise((resolve) => { releaseTranscriber = resolve })
  const runtime = await startServer({
    transcribeAudio: async () => {
      await transcriberGate
      return { text: 'Fire near North Warehouse.', language: 'en', segments: [] }
    },
  })
  try {
    const event = callEvent()
    await sendWebhook(runtime.baseUrl, event)
    const response = await deliverRecording(runtime.baseUrl, event.callId, validWave(), { eventId: 'async-recording-event' })
    assert.equal(response.status, 202)
    const accepted = await response.json()
    assert.equal(accepted.transcriptionStatus, 'PROCESSING')
    assert.equal((await (await getCallStatus(runtime.baseUrl, accepted.callId)).json()).transcriptionStatus, 'PROCESSING')
    releaseTranscriber()
    const completed = await waitForCallStatus(runtime.baseUrl, accepted.callId, 'COMPLETED')
    assert.ok(completed.incidentEventId)
  } finally {
    releaseTranscriber?.()
    await runtime.close()
  }
})

test('development audio test mode is authenticated, marked synthetic, and disabled in production', async () => {
  const transcribeAudio = async () => ({ text: 'Fire at North Warehouse. Assistance is needed.', language: 'en', segments: [] })
  const runtime = await startServer({ transcribeAudio })
  try {
    const url = `${runtime.baseUrl}/development/inbound-calls/test`
    assert.equal((await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: validWave() })).status, 401)
    assert.equal((await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer driver-token', 'Content-Type': 'application/octet-stream' },
      body: validWave(),
    })).status, 403)
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer approved-token',
        'Content-Type': 'application/octet-stream',
        'X-Audio-Filename': 'test.wav',
      },
      body: validWave(),
    })
    assert.equal(response.status, 201)
    const result = await response.json()
    assert.equal(result.simulated, true)
    assert.equal(result.incident.simulated, true)
    assert.match(result.incident.content, /^SIMULATED TEST CALL:/)
    assert.equal(result.incident.verificationStatus, 'UNVERIFIED')
  } finally {
    await runtime.close()
  }

  const production = await startServer({ transcribeAudio, isProduction: true })
  try {
    const response = await fetch(`${production.baseUrl}/development/inbound-calls/test`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer approved-token',
        'Content-Type': 'application/octet-stream',
      },
      body: validWave(),
    })
    assert.equal(response.status, 404)
  } finally {
    await production.close()
  }
})

test('transcript analysis normalizes and tokenizes text with explainable severity and missing-location evidence', () => {
  const result = analyzeEmergencyTranscript('ＦＩＲＥ   at North Warehouse; 3 people injured')
  assert.equal(result.normalizedText, 'FIRE at North Warehouse; 3 people injured')
  assert.ok(result.tokens.includes('Warehouse'))
  assert.equal(result.emergencyCategory, 'Fire')
  assert.equal(result.severity, 'High')
  assert.equal(result.peopleInjured, 3)
  assert.ok(result.evidence.severity.length > 0)
  assert.equal(typeof result.confidence.severity, 'number')

  const unknown = analyzeEmergencyTranscript('Power is out.')
  assert.equal(unknown.reportedLocation, 'Unknown')
  assert.deepEqual(unknown.evidence.location, [])
  assert.equal(unknown.confidence.location, 0)
})
