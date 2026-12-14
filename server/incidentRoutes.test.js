import assert from 'node:assert/strict'
import test from 'node:test'
import Database from 'better-sqlite3'
import express from 'express'
import { createRequireApprovedPersonnel } from './approvedPersonnel.js'
import { createIncidentEventHub } from './incidentEventStream.js'
import { ingestIncidentEvent } from './incidentIngestion.js'
import { createIncidentRouter } from './incidentRoutes.js'
import { runMigrations } from './migrate.js'
import { createSimulationScenarios } from './simulationScenarios.js'

const roles = new Set(['ANALYST', 'SUPER_ADMIN', 'RESCUE_OPERATOR'])

const createSupabaseStub = (profileForToken) => ({
  auth: {
    getUser: async (token) => token === 'valid-token'
      ? { data: { user: { id: 'approved-user' } }, error: null }
      : { data: { user: null }, error: new Error('Invalid access token') },
  },
  from: () => ({
    select: () => ({
      eq: (_column, userId) => ({
        maybeSingle: async () => ({ data: profileForToken(userId), error: null }),
      }),
    }),
  }),
})

const startServer = async ({ profile, isProduction = false } = {}) => {
  const db = new Database(':memory:')
  runMigrations(db)
  const app = express()
  const eventHub = createIncidentEventHub()
  app.use(express.json())
  app.use('/api', createIncidentRouter({
    db,
    requireApprovedPersonnel: createRequireApprovedPersonnel(
      createSupabaseStub((userId) => profile(userId)),
      roles,
    ),
    eventHub,
    simulationEvents: createSimulationScenarios({}),
    isProduction,
  }))
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  const address = server.address()
  return {
    db,
    eventHub,
    baseUrl: `http://127.0.0.1:${address.port}/api`,
    close: async () => {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
      db.close()
    },
  }
}

const readUntil = async (reader, decoder, current, predicate) => {
  let output = current
  while (!predicate(output)) {
    const { value, done } = await reader.read()
    if (done) throw new Error('SSE stream ended before expected event.')
    output += decoder.decode(value, { stream: true })
  }
  return output
}

test('valid approved token receives persisted events, creates a located test incident, and verifies it', async () => {
  const runtime = await startServer({
    profile: () => ({ id: 'approved-user', role: 'ANALYST', authorization_status: 'APPROVED' }),
  })
  const controller = new AbortController()
  let reader
  try {
    const streamResponse = await fetch(`${runtime.baseUrl}/incident-events/stream`, {
      headers: { Authorization: 'Bearer valid-token' },
      signal: controller.signal,
    })
    assert.equal(streamResponse.status, 200)
    reader = streamResponse.body.getReader()
    const decoder = new TextDecoder()
    let streamText = await readUntil(reader, decoder, '', (text) => text.includes('event: snapshot'))

    const runId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const simulationResponse = await fetch(`${runtime.baseUrl}/development/simulation/event`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, eventIndex: 0 }),
    })
    assert.equal(simulationResponse.status, 201)
    const { event } = await simulationResponse.json()
    assert.equal(event.simulated, true)
    assert.equal(event.sourceType, 'CALL')
    assert.ok(Number.isFinite(event.latitude))
    assert.ok(Number.isFinite(event.longitude))
    streamText = await readUntil(reader, decoder, streamText, (text) => (
      text.includes('event: incident') && text.includes(event.id)
    ))
    assert.match(streamText, /SIMULATED TEST CALL/)

    const verifyResponse = await fetch(`${runtime.baseUrl}/incident-events/${event.id}/verification`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
    })
    assert.equal(verifyResponse.status, 200)
    const verified = await verifyResponse.json()
    assert.equal(verified.verificationStatus, 'VERIFIED')
    assert.equal(verified.verifiedBy, 'approved-user')
    assert.equal(verified.verificationSource, 'MANUAL')
    assert.equal(
      runtime.db.prepare('SELECT verification_status FROM ingested_events WHERE id = ?').get(event.id).verification_status,
      'VERIFIED',
    )
    streamText = await readUntil(reader, decoder, streamText, (text) => (
      text.includes('event: incident') && text.includes('"verificationStatus":"VERIFIED"')
    ))
    assert.ok(streamText.includes(event.id))

    const feedResponse = await fetch(`${runtime.baseUrl}/incident-events`, {
      headers: { Authorization: 'Bearer valid-token' },
    })
    const feed = await feedResponse.json()
    assert.equal(feed.length, 1)
    assert.equal(feed[0].id, event.id)
  } finally {
    await reader?.cancel().catch(() => undefined)
    controller.abort()
    await runtime.close()
  }
})

test('incident routes reject unauthenticated, invalid-token, and unsupported-role requests', async () => {
  const runtime = await startServer({
    profile: () => ({ id: 'unapproved-user', role: 'STUDENT', authorization_status: 'APPROVED' }),
  })
  try {
    const unauthenticated = await fetch(`${runtime.baseUrl}/incident-events/stream`)
    assert.equal(unauthenticated.status, 401)

    const invalidToken = await fetch(`${runtime.baseUrl}/incident-events`, {
      headers: { Authorization: 'Bearer invalid-token' },
    })
    assert.equal(invalidToken.status, 401)

    const unauthorizedRole = await fetch(`${runtime.baseUrl}/incident-events`, {
      headers: { Authorization: 'Bearer valid-token' },
    })
    assert.equal(unauthorizedRole.status, 403)

    const verificationDenied = await fetch(`${runtime.baseUrl}/incident-events/event-id/verification`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
    })
    assert.equal(verificationDenied.status, 403)
  } finally {
    await runtime.close()
  }
})

test('rescue operators cannot read the general incident feed or stream', async () => {
  const runtime = await startServer({
    profile: () => ({ id: 'approved-user', role: 'RESCUE_OPERATOR', authorization_status: 'APPROVED' }),
  })
  try {
    const feed = await fetch(`${runtime.baseUrl}/incident-events`, {
      headers: { Authorization: 'Bearer valid-token' },
    })
    assert.equal(feed.status, 403)
    assert.deepEqual(await feed.json(), {
      error: 'Use the assigned driver portal to view incident details.',
    })

    const stream = await fetch(`${runtime.baseUrl}/incident-events/stream`, {
      headers: { Authorization: 'Bearer valid-token' },
    })
    assert.equal(stream.status, 403)
  } finally {
    await runtime.close()
  }
})

test('simulation routes validate input and are unavailable in production', async () => {
  const authorizedProfile = () => ({ id: 'approved-user', role: 'ANALYST', authorization_status: 'APPROVED' })
  const development = await startServer({ profile: authorizedProfile })
  try {
    const invalid = await fetch(`${development.baseUrl}/development/simulation/event`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId: 'bad', eventIndex: 0 }),
    })
    assert.equal(invalid.status, 400)
    assert.deepEqual(await invalid.json(), { error: 'A valid simulation run ID is required.' })

    const invalidIndex = await fetch(`${development.baseUrl}/development/simulation/event`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', eventIndex: 3 }),
    })
    assert.equal(invalidIndex.status, 400)
    assert.deepEqual(await invalidIndex.json(), {
      error: 'The simulation event index must be between 0 and 2.',
    })
  } finally {
    await development.close()
  }

  const production = await startServer({ profile: authorizedProfile, isProduction: true })
  try {
    const hidden = await fetch(`${production.baseUrl}/development/simulation/event`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', eventIndex: 0 }),
    })
    assert.equal(hidden.status, 404)

    const hiddenVerification = await fetch(`${production.baseUrl}/development/simulation/verify`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token' },
    })
    assert.equal(hiddenVerification.status, 404)
  } finally {
    await production.close()
  }
})

test('authorized three-event simulation persists and returns exactly labeled call, SMS, and report events', async () => {
  const runtime = await startServer({
    profile: () => ({ id: 'approved-user', role: 'ANALYST', authorization_status: 'APPROVED' }),
  })
  const runId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

  try {
    const responses = await Promise.all([0, 1, 2].map((eventIndex) => fetch(
      `${runtime.baseUrl}/development/simulation/event`,
      {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId, eventIndex }),
      },
    )))
    assert.deepEqual(responses.map((response) => response.status), [201, 201, 201])
    const results = await Promise.all(responses.map((response) => response.json()))
    const events = results.map(({ event }) => event)
    assert.deepEqual(events.map((event) => event.sourceType), ['CALL', 'SMS', 'REPORT'])
    assert.ok(events.every((event) => event.simulated))
    assert.ok(events.every((event) => event.location.startsWith('SYNTHETIC TEST LOCATION')))
    assert.ok(events.every((event) => event.content.startsWith('SIMULATED TEST')))
    assert.ok(events.every((event) => (
      Number.isFinite(event.latitude) && event.latitude >= -90 && event.latitude <= 90
      && Number.isFinite(event.longitude) && event.longitude >= -180 && event.longitude <= 180
    )))
    assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM ingested_events').get().count, 3)

    const feedResponse = await fetch(`${runtime.baseUrl}/incident-events`, {
      headers: { Authorization: 'Bearer valid-token' },
    })
    assert.equal(feedResponse.status, 200)
    const feed = await feedResponse.json()
    assert.equal(feed.length, 3)
    assert.deepEqual(
      new Set(feed.map((event) => event.id)),
      new Set(events.map((event) => event.id)),
    )
    assert.ok(feed.every((event) => event.simulated))
  } finally {
    await runtime.close()
  }
})

test('only the authorized development path auto-verifies persisted synthetic events', async () => {
  const runtime = await startServer({
    profile: () => ({ id: 'approved-user', role: 'ANALYST', authorization_status: 'APPROVED' }),
  })

  try {
    const simulatedEvents = []
    for (const eventIndex of [0, 1, 2]) {
      const response = await fetch(`${runtime.baseUrl}/development/simulation/event`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          eventIndex,
        }),
      })
      assert.equal(response.status, 201)
      simulatedEvents.push((await response.json()).event)
    }
    const realEvent = ingestIncidentEvent(runtime.db, {
      idempotencyKey: 'real-incident:test-record',
      sourceType: 'CALL',
      content: 'Incident test record without coordinates.',
      location: 'Test-only unlocated record',
      simulated: false,
      createdBy: 'approved-user',
    }).event

    const unauthenticated = await fetch(`${runtime.baseUrl}/development/simulation/verify`, {
      method: 'POST',
    })
    assert.equal(unauthenticated.status, 401)

    const unauthorized = await startServer({
      profile: () => ({ id: 'unapproved-user', role: 'STUDENT', authorization_status: 'APPROVED' }),
    })
    try {
      const forbidden = await fetch(`${unauthorized.baseUrl}/development/simulation/verify`, {
        method: 'POST',
          headers: { Authorization: 'Bearer valid-token' },
      })
      assert.equal(forbidden.status, 403)
    } finally {
      await unauthorized.close()
    }

    const response = await fetch(`${runtime.baseUrl}/development/simulation/verify`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventIds: [realEvent.id], simulated: true }),
    })
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.deepEqual(
      result.events.map((event) => event.id).sort(),
      simulatedEvents.map((event) => event.id).sort(),
    )
    assert.ok(result.events.every((event) => event.verificationStatus === 'VERIFIED'))
    assert.ok(result.events.every((event) => event.verificationSource === 'DEVELOPMENT_AUTO'))
    assert.ok(result.events.every((event) => event.verifiedBy === 'approved-user' && event.verifiedAt))

    const realRecord = runtime.db.prepare(`
      SELECT verification_status, verified_by, verified_at, verification_source
      FROM ingested_events WHERE id = ?
    `).get(realEvent.id)
    assert.deepEqual(realRecord, {
      verification_status: 'UNVERIFIED',
      verified_by: null,
      verified_at: null,
      verification_source: null,
    })
  } finally {
    await runtime.close()
  }
})

test('development simulation failures return safe actionable diagnostics', async () => {
  const runtime = await startServer({
    profile: () => ({ id: 'approved-user', role: 'ANALYST', authorization_status: 'APPROVED' }),
  })

  try {
    runtime.db.exec(`
      CREATE TRIGGER fail_simulation_insert BEFORE INSERT ON ingested_events
      BEGIN
        SELECT RAISE(ABORT, 'sensitive database detail');
      END;
    `)
    const response = await fetch(`${runtime.baseUrl}/development/simulation/event`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        eventIndex: 0,
      }),
    })

    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), {
      error: 'The simulated emergency event could not be processed.',
      diagnostic: 'Server error (SQLITE_CONSTRAINT_TRIGGER); check the development server logs for details.',
    })
  } finally {
    await runtime.close()
  }
})
