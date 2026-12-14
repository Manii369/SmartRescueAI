import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { attachIncidentEventStream, createIncidentEventHub } from './incidentEventStream.js'

const response = () => {
  const emitter = new EventEmitter()
  const chunks = []
  return Object.assign(emitter, {
    chunks,
    statusCode: null,
    headers: null,
    writableEnded: false,
    destroyed: false,
    status(code) {
      this.statusCode = code
      return this
    },
    set(headers) {
      this.headers = headers
      return this
    },
    flushHeaders() {},
    write(chunk) {
      chunks.push(chunk)
      return true
    },
  })
}

test('SSE sends persisted snapshot then delivers newly ingested events once', () => {
  const hub = createIncidentEventHub()
  const res = response()
  const cleanup = attachIncidentEventStream({
    response: res,
    hub,
    loadSnapshot: () => [{ id: 'existing-event' }],
    heartbeatIntervalMs: 60_000,
  })
  try {
    assert.equal(res.statusCode, 200)
    assert.match(res.headers['Content-Type'], /text\/event-stream/)
    assert.ok(res.chunks.some((chunk) => chunk.includes('"id":"existing-event"')))
    assert.equal(hub.subscriberCount, 1)

    hub.publish({ id: 'new-event', severity: 'High' })
    const deliveries = res.chunks.filter((chunk) => chunk.includes('"id":"new-event"'))
    assert.equal(deliveries.length, 1)
    assert.match(deliveries[0], /event: incident/)
  } finally {
    cleanup()
  }
  assert.equal(hub.subscriberCount, 0)
})

test('SSE subscriptions are removed when the client disconnects', () => {
  const hub = createIncidentEventHub()
  const res = response()
  attachIncidentEventStream({
    response: res,
    hub,
    loadSnapshot: () => [],
    heartbeatIntervalMs: 60_000,
  })

  res.emit('close')
  assert.equal(hub.subscriberCount, 0)
})
