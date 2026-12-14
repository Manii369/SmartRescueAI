import assert from 'node:assert/strict'
import test from 'node:test'
import { clusterIncidents, upsertIncidentEvent } from '../src/services/incidentClustering.js'

const event = (id, latitude, longitude, minutes, category = 'Flood', overrides = {}) => ({
  id,
  latitude,
  longitude,
  receivedAt: new Date(Date.UTC(2026, 9, 14, 0, minutes)).toISOString(),
  emergencyCategory: category,
  severity: 'High',
  peopleAffected: 2,
  ...overrides,
})

test('clusters nearby events within the configured time window and aggregates severity and people', () => {
  const result = clusterIncidents([
    event('a', 14.45, 79.98, 0),
    event('b', 14.46, 79.98, 10, 'Fire', { severity: 'Critical', peopleAffected: 3 }),
  ], { radiusKm: 5, windowMinutes: 30 })
  assert.equal(result.clusters.length, 1)
  assert.equal(result.clusters[0].eventCount, 2)
  assert.equal(result.clusters[0].peopleAffected, 5)
  assert.equal(result.clusters[0].severity, 'Critical')
  assert.deepEqual(result.clusters[0].categoryCounts, { Flood: 1, Fire: 1 })
})

test('keeps incidents in separate clusters outside configured distance or time windows', () => {
  const result = clusterIncidents([
    event('near-but-late', 14.45, 79.98, 0),
    event('near-but-late-2', 14.45, 79.98, 60),
    event('far', 15.5, 80.5, 5),
  ], { radiusKm: 5, windowMinutes: 30 })
  assert.equal(result.clusters.length, 3)
})

test('flags possible duplicates for review but retains each incident and never merges records', () => {
  const result = clusterIncidents([
    event('first', 14.45, 79.98, 0),
    event('second', 14.451, 79.981, 5),
    event('different-category', 14.451, 79.981, 5, 'Fire'),
  ], { radiusKm: 5, windowMinutes: 30, duplicateRadiusKm: 1, duplicateWindowMinutes: 10 })
  assert.deepEqual(result.possibleDuplicateIds.sort(), ['first', 'second'])
  assert.equal(result.clusters[0].events.length, 3)
  assert.equal(result.clusters[0].events.map((item) => item.id).length, 3)
})

test('keeps events without stored coordinates as individual unlocated clusters', () => {
  const result = clusterIncidents([
    event('unlocated-a', null, null, 0),
    event('unlocated-b', null, null, 1),
  ])
  assert.equal(result.clusters.length, 2)
  assert.ok(result.clusters.every((cluster) => !cluster.located && cluster.center === null))
})

test('replayed stream events update by stable ID without creating duplicates', () => {
  const original = { ...event('stable-id', 14.45, 79.98, 0), content: 'First delivery' }
  const replay = { ...original, content: 'Latest delivery' }
  const received = upsertIncidentEvent(upsertIncidentEvent([], original), replay)
  assert.equal(received.length, 1)
  assert.equal(received[0].id, 'stable-id')
  assert.equal(received[0].content, 'Latest delivery')
})
