import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import path from 'node:path'
import express, { Router } from 'express'
import { getSupportedAudioType } from './audioValidation.js'
import { ingestIncidentEvent } from './incidentIngestion.js'
import { analyzeEmergencyTranscript } from './transcriptAnalysis.js'

const maxAudioBytes = 25_000_000
const maxWebhookAgeSeconds = 300
const allowedEventTypes = new Set(['call.started', 'call.status', 'recording.ready', 'recording.failed'])
const callStatuses = new Set(['IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED'])

class PipelineError extends Error {
  constructor(status, message, code) {
    super(message)
    this.status = status
    this.code = code
  }
}

const validIdentifier = (value) => (
  typeof value === 'string' && /^[A-Za-z0-9._:-]{1,160}$/.test(value)
)

const validateOccurredAt = (value) => {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new PipelineError(400, 'A valid event timestamp is required.', 'INVALID_TIMESTAMP')
  }
  return new Date(value).toISOString()
}

const safeFailureCode = (error) => (
  typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
    ? error.code
    : 'TRANSCRIPTION_FAILED'
)

const signatureMatches = (secret, timestamp, signedPayload, suppliedSignature) => {
  if (!secret || !/^\d{1,12}$/.test(timestamp || '') || !/^[a-f0-9]{64}$/i.test(suppliedSignature || '')) {
    return false
  }
  const timestampSeconds = Number(timestamp)
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > maxWebhookAgeSeconds) return false
  const expected = createHmac('sha256', secret)
    .update(timestamp)
    .update('.')
    .update(signedPayload)
    .digest()
  const supplied = Buffer.from(suppliedSignature, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export const signInboundPayload = (secret, timestamp, payload) => createHmac('sha256', secret)
  .update(String(timestamp))
  .update('.')
  .update(payload)
  .digest('hex')

export const createOpenAITranscriber = (apiKey) => async ({ audio, filename, mimeType, language }) => {
  if (!apiKey) throw new PipelineError(503, 'Audio transcription is not configured. Set OPENAI_API_KEY on the server.', 'TRANSCRIPTION_NOT_CONFIGURED')
  const form = new FormData()
  form.append('file', new Blob([audio], { type: mimeType }), path.basename(filename))
  form.append('model', 'whisper-1')
  form.append('response_format', 'verbose_json')
  if (language && /^[a-z]{2}$/.test(language)) form.append('language', language)

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  })
  if (!response.ok) {
    throw new PipelineError(502, 'The configured speech-to-text service could not transcribe this call.', 'TRANSCRIPTION_PROVIDER_FAILED')
  }
  const result = await response.json()
  if (typeof result.text !== 'string' || !result.text.trim()) {
    throw new PipelineError(422, 'The speech-to-text service returned an empty transcript.', 'EMPTY_TRANSCRIPT')
  }
  return {
    text: result.text.trim(),
    language: typeof result.language === 'string' ? result.language : language ?? null,
    segments: Array.isArray(result.segments)
      ? result.segments.filter((segment) => (
          Number.isFinite(segment?.start) && Number.isFinite(segment?.end) && typeof segment?.text === 'string'
        )).map((segment) => ({ start: segment.start, end: segment.end, text: segment.text }))
      : [],
  }
}

export const createInboundCallRouter = ({
  db,
  eventHub,
  requireApprovedPersonnel,
  webhookSecret,
  providerName = 'generic',
  transcribeAudio,
  isProduction = false,
}) => {
  const router = Router()
  const activeTranscriptions = new Set()
  const maxConcurrentInboundTranscriptions = 8
  const requireNonDriver = (req, res, next) => {
    if (req.authorizedUser.role === 'RESCUE_OPERATOR') {
      res.status(403).json({ error: 'Rescue operators cannot submit or review inbound call data.' })
      return
    }
    next()
  }

  const authenticateWebhook = (req, res, next) => {
    if (!webhookSecret) {
      res.status(503).json({ error: 'Inbound call webhook authentication is not configured.' })
      return
    }
    const rawBody = req.rawBody
    const timestamp = req.get('x-provider-timestamp')
    const signature = req.get('x-provider-signature')
    if (
      !Buffer.isBuffer(rawBody)
      || !signatureMatches(webhookSecret, timestamp, rawBody, signature)
    ) {
      res.status(401).json({ error: 'Invalid or expired provider webhook signature.' })
      return
    }
    next()
  }

  const authenticateAudio = (req, res, next) => {
    if (!webhookSecret) {
      res.status(503).json({ error: 'Inbound call webhook authentication is not configured.' })
      return
    }
    const timestamp = req.get('x-provider-timestamp') || ''
    const eventId = req.get('x-provider-event-id') || ''
    const callId = req.params.callId
    const signature = req.get('x-provider-signature') || ''
    const rawAudio = req.body
    if (
      !validIdentifier(eventId)
      || !validIdentifier(callId)
      || !Buffer.isBuffer(rawAudio)
      || !/^\d{1,12}$/.test(timestamp)
      || !/^[a-f0-9]{64}$/i.test(signature)
      || Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > maxWebhookAgeSeconds
    ) {
      res.status(401).json({ error: 'Invalid or expired provider recording signature.' })
      return
    }
    const signedPayload = Buffer.concat([
      Buffer.from(`${eventId}.${callId}.`),
      rawAudio,
    ])
    const expected = createHmac('sha256', webhookSecret)
      .update(timestamp)
      .update('.')
      .update(signedPayload)
      .digest()
    const supplied = Buffer.from(signature, 'hex')
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      res.status(401).json({ error: 'Invalid or expired provider recording signature.' })
      return
    }
    next()
  }

  router.post('/inbound-calls/webhook', authenticateWebhook, (req, res) => {
    let payload
    try {
      payload = JSON.parse(req.rawBody.toString('utf8'))
    } catch {
      res.status(400).json({ error: 'Webhook body must be valid JSON.' })
      return
    }
    const acceptedFields = new Set(['eventId', 'callId', 'eventType', 'occurredAt', 'status', 'language'])
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || Object.keys(payload).some((key) => !acceptedFields.has(key))
      || !validIdentifier(payload.eventId)
      || !validIdentifier(payload.callId)
      || !allowedEventTypes.has(payload.eventType)
    ) {
      res.status(400).json({ error: 'Webhook payload contains invalid or unsupported call event fields.' })
      return
    }

    let occurredAt
    try {
      occurredAt = validateOccurredAt(payload.occurredAt)
    } catch (error) {
      res.status(error.status).json({ error: error.message })
      return
    }
    if (payload.language !== undefined && (
      typeof payload.language !== 'string' || !/^[a-z]{2}(?:-[A-Z]{2})?$/.test(payload.language)
    )) {
      res.status(400).json({ error: 'Language must be a valid language tag.' })
      return
    }
    if (payload.eventType === 'call.status' && !callStatuses.has(payload.status)) {
      res.status(400).json({ error: 'Unsupported call status.' })
      return
    }
    if (payload.eventType !== 'call.status' && payload.status !== undefined) {
      res.status(400).json({ error: 'Status is only accepted for call.status events.' })
      return
    }

    const now = new Date().toISOString()
    try {
      const result = db.transaction(() => {
        const priorEvent = db.prepare('SELECT event_id, call_id FROM inbound_call_webhook_events WHERE event_id = ?').get(payload.eventId)
        if (priorEvent) return { duplicate: true, call: db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(priorEvent.call_id) }

        let call = db.prepare('SELECT * FROM inbound_calls WHERE provider = ? AND provider_call_id = ?')
          .get(providerName, payload.callId)
        if (!call) {
          const id = randomUUID()
          db.prepare(`
            INSERT INTO inbound_calls (
              id, provider, provider_call_id, call_status, transcription_status, language,
              occurred_at, created_at, updated_at
            ) VALUES (?, ?, ?, 'IN_PROGRESS', 'PENDING', ?, ?, ?, ?)
          `).run(id, providerName, payload.callId, payload.language ?? null, occurredAt, now, now)
          call = db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(id)
        }

        const nextCallStatus = payload.eventType === 'call.status'
          ? payload.status
          : payload.eventType === 'recording.failed' ? 'FAILED' : call.call_status
        const nextTranscriptionStatus = payload.eventType === 'recording.failed'
          ? 'FAILED'
          : payload.eventType === 'recording.ready' && call.transcription_status !== 'COMPLETED'
            ? 'PENDING'
            : call.transcription_status
        db.prepare(`
          UPDATE inbound_calls SET call_status = ?, transcription_status = ?,
            language = COALESCE(?, language), failure_code = ?, updated_at = ? WHERE id = ?
        `).run(
          nextCallStatus,
          nextTranscriptionStatus,
          payload.language ?? null,
          payload.eventType === 'recording.failed' ? 'RECORDING_UNAVAILABLE' : null,
          now,
          call.id,
        )
        db.prepare(`
          INSERT INTO inbound_call_webhook_events (event_id, call_id, event_type, received_at)
          VALUES (?, ?, ?, ?)
        `).run(payload.eventId, call.id, payload.eventType, now)
        return { duplicate: false, call: db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(call.id) }
      })()
      res.status(result.duplicate ? 200 : 202).json({
        accepted: true,
        duplicate: result.duplicate,
        callId: result.call.id,
        callStatus: result.call.call_status,
        transcriptionStatus: result.call.transcription_status,
      })
    } catch (error) {
      if (error?.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(200).json({ accepted: true, duplicate: true })
        return
      }
      console.error('INBOUND CALL WEBHOOK ERROR:', safeFailureCode(error))
      res.status(500).json({ error: 'The inbound call webhook could not be processed.' })
    }
  })

  router.get('/inbound-calls/:id', requireApprovedPersonnel, requireNonDriver, (req, res) => {
    const call = db.prepare(`
      SELECT id, call_status, transcription_status, language, transcript_id,
        incident_event_id, failure_code, occurred_at, updated_at
      FROM inbound_calls WHERE id = ?
    `).get(req.params.id)
    if (!call) {
      res.status(404).json({ error: 'Inbound call not found.' })
      return
    }
    res.json({
      id: call.id,
      callStatus: call.call_status,
      transcriptionStatus: call.transcription_status,
      language: call.language,
      transcriptId: call.transcript_id,
      incidentEventId: call.incident_event_id,
      failureCode: call.failure_code,
      occurredAt: call.occurred_at,
      updatedAt: call.updated_at,
    })
  })

  const processRecording = async ({ rawAudio, call, filename, simulated }) => {
    const audioType = getSupportedAudioType(filename, rawAudio)
    if (!audioType) throw new PipelineError(415, 'Recording is not a supported audio file with a valid content signature.', 'INVALID_AUDIO')
    if (rawAudio.length === 0 || rawAudio.length > maxAudioBytes) {
      throw new PipelineError(rawAudio.length > maxAudioBytes ? 413 : 400, 'Recording must contain between 1 byte and 25 MB of audio.', 'INVALID_AUDIO_SIZE')
    }

    const now = new Date().toISOString()
    const claimed = db.prepare(`
      UPDATE inbound_calls SET transcription_status = 'PROCESSING', failure_code = NULL, updated_at = ?
      WHERE id = ? AND transcription_status IN ('PENDING', 'FAILED')
    `).run(now, call.id)
    if (claimed.changes === 0) {
      const latest = db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(call.id)
      return {
        duplicate: latest.transcription_status === 'COMPLETED',
        processing: latest.transcription_status === 'PROCESSING',
        call: latest,
      }
    }

    try {
      if (typeof transcribeAudio !== 'function') {
        throw new PipelineError(503, 'Audio transcription is not configured. Set OPENAI_API_KEY on the server.', 'TRANSCRIPTION_NOT_CONFIGURED')
      }
      const transcription = await transcribeAudio({
        audio: rawAudio,
        filename,
        mimeType: audioType.mime,
        language: call.language,
      })
      if (typeof transcription?.text !== 'string' || !transcription.text.trim()) {
        throw new PipelineError(422, 'The speech-to-text service returned an empty transcript.', 'EMPTY_TRANSCRIPT')
      }
      const analysis = analyzeEmergencyTranscript(transcription.text)
      const transcriptText = analysis.normalizedText
      if (!transcriptText) throw new PipelineError(422, 'The speech-to-text service returned an empty transcript.', 'EMPTY_TRANSCRIPT')

      const transcriptId = randomUUID()
      const transcriptTimestamp = call.occurred_at
      const incident = db.transaction(() => {
        db.prepare(`
          INSERT INTO transcripts (
            id, transcript_text, source_type, incident_timestamp, emergency_category,
            reported_location, severity, processing_status, created_by, incident_reference,
            extracted_details, created_at, updated_at
          ) VALUES (?, ?, 'authorized_call_integration', ?, ?, ?, ?, 'completed', ?, NULL, ?, ?, ?)
        `).run(
          transcriptId,
          transcriptText,
          transcriptTimestamp,
          analysis.emergencyCategory,
          analysis.reportedLocation,
          analysis.severity,
          `inbound:${call.provider}`,
          JSON.stringify({
            ...analysis,
            language: transcription.language ?? call.language ?? null,
            segments: transcription.segments ?? [],
            locationStatus: analysis.reportedLocation === 'Unknown' ? 'UNKNOWN' : 'UNGEOCODED',
          }),
          now,
          now,
        )
        const ingested = ingestIncidentEvent(db, {
          idempotencyKey: `inbound-call:${call.provider}:${call.provider_call_id}`,
          sourceType: 'CALL',
          content: simulated ? `SIMULATED TEST CALL: ${transcriptText}` : transcriptText,
          location: analysis.reportedLocation,
          receivedAt: call.occurred_at,
          simulated,
          createdBy: `inbound:${call.provider}`,
        })
        db.prepare(`
          UPDATE inbound_calls SET transcription_status = 'COMPLETED', language = COALESCE(?, language),
            transcript_id = ?, incident_event_id = ?, failure_code = NULL, updated_at = ? WHERE id = ?
        `).run(transcription.language ?? null, transcriptId, ingested.event.id, new Date().toISOString(), call.id)
        return ingested.event
      })()
      return { duplicate: false, processing: false, call: db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(call.id), incident }
    } catch (error) {
      const code = safeFailureCode(error)
      db.prepare(`
        UPDATE inbound_calls SET transcription_status = 'FAILED', failure_code = ?, updated_at = ? WHERE id = ?
      `).run(code, new Date().toISOString(), call.id)
      throw error
    }
  }

  router.post(
    '/inbound-calls/:callId/recording',
    (req, res, next) => {
      expressRawAudio(req, res, next)
    },
    authenticateAudio,
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Send the recording as application/octet-stream.' })
        return
      }
      const call = db.prepare('SELECT * FROM inbound_calls WHERE provider = ? AND provider_call_id = ?')
        .get(providerName, req.params.callId)
      if (!call) {
        res.status(404).json({ error: 'Inbound call not found.' })
        return
      }
      const eventId = req.get('x-provider-event-id')
      const filename = req.get('x-audio-filename') || 'recording.wav'
      const audioType = getSupportedAudioType(filename, req.body)
      if (!audioType) {
        res.status(415).json({ error: 'Recording is not a supported audio file with a valid content signature.' })
        return
      }
      if (!req.body.length || req.body.length > maxAudioBytes) {
        res.status(req.body.length > maxAudioBytes ? 413 : 400).json({
          error: 'Recording must contain between 1 byte and 25 MB of audio.',
        })
        return
      }
      if (activeTranscriptions.size >= maxConcurrentInboundTranscriptions) {
        res.status(429).json({ error: 'Inbound transcription capacity is currently full. Retry the recording delivery.' })
        return
      }
      try {
        const inserted = db.prepare(`
          INSERT INTO inbound_call_webhook_events (event_id, call_id, event_type, received_at)
          VALUES (?, ?, 'recording.delivered', ?)
          ON CONFLICT(event_id) DO NOTHING
        `).run(eventId, call.id, new Date().toISOString())
        if (!inserted.changes) {
          res.status(200).json({ accepted: true, duplicate: true, transcriptionStatus: call.transcription_status })
          return
        }

        if (call.transcription_status === 'COMPLETED') {
          res.status(200).json({
            accepted: true,
            duplicate: true,
            callId: call.id,
            transcriptionStatus: 'COMPLETED',
            incidentEventId: call.incident_event_id,
          })
          return
        }
        if (call.transcription_status === 'PROCESSING') {
          res.status(202).json({
            accepted: true,
            duplicate: true,
            callId: call.id,
            transcriptionStatus: 'PROCESSING',
          })
          return
        }
        activeTranscriptions.add(call.id)
        const processing = processRecording({
          rawAudio: req.body,
          call,
          filename,
          simulated: false,
        })
        void processing
          .then((result) => { if (result.incident) eventHub.publish(result.incident) })
          .catch((error) => console.error('INBOUND CALL TRANSCRIPTION ERROR:', safeFailureCode(error)))
          .finally(() => activeTranscriptions.delete(call.id))
        const current = db.prepare('SELECT transcription_status FROM inbound_calls WHERE id = ?').get(call.id)
        res.status(202).json({
          accepted: true,
          callId: call.id,
          transcriptionStatus: current.transcription_status,
        })
      } catch (error) {
        if (error?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
          res.status(404).json({ error: 'Inbound call not found.' })
          return
        }
        const status = Number.isInteger(error?.status) ? error.status : 502
        console.error('INBOUND CALL TRANSCRIPTION ERROR:', safeFailureCode(error))
        res.status(status).json({
          error: status === 415 || status === 413 || status === 400
            ? error.message
            : 'The inbound call recording could not be transcribed.',
          transcriptionStatus: 'FAILED',
          failureCode: safeFailureCode(error),
        })
      }
    },
  )

  router.post(
    '/development/inbound-calls/test',
    (_req, res, next) => {
      if (isProduction) {
        res.status(404).json({ error: 'Not found.' })
        return
      }
      next()
    },
    requireApprovedPersonnel,
    requireNonDriver,
    expressRawAudio,
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Send the simulated test recording as application/octet-stream.' })
        return
      }
      const callId = `test-${randomUUID()}`
      const now = new Date().toISOString()
      const id = randomUUID()
      db.prepare(`
        INSERT INTO inbound_calls (
          id, provider, provider_call_id, call_status, transcription_status,
          occurred_at, created_at, updated_at
        ) VALUES (?, 'development-test', ?, 'COMPLETED', 'PENDING', ?, ?, ?)
      `).run(id, callId, now, now, now)
      const call = db.prepare('SELECT * FROM inbound_calls WHERE id = ?').get(id)
      try {
        const result = await processRecording({
          rawAudio: req.body,
          call,
          filename: req.get('x-audio-filename') || 'test-recording.wav',
          simulated: true,
        })
        if (result.incident) eventHub.publish(result.incident)
        res.status(201).json({
          simulated: true,
          callId: result.call.id,
          transcriptionStatus: result.call.transcription_status,
          incident: result.incident,
        })
      } catch (error) {
        const status = Number.isInteger(error?.status) ? error.status : 502
        console.error('DEVELOPMENT INBOUND TEST TRANSCRIPTION ERROR:', safeFailureCode(error))
        res.status(status).json({
          simulated: true,
          error: error.message,
          transcriptionStatus: 'FAILED',
          failureCode: safeFailureCode(error),
        })
      }
    },
  )

  return router
}

const expressRawAudio = (req, res, next) => {
  express.raw({ type: 'application/octet-stream', limit: maxAudioBytes })(req, res, (error) => {
    if (error) {
      const status = error.type === 'entity.too.large' ? 413 : 400
      res.status(status).json({ error: status === 413 ? 'Audio files must be 25 MB or smaller.' : 'The audio request is invalid.' })
      return
    }
    next()
  })
}
