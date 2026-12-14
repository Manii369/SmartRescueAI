import assert from 'node:assert/strict'
import test from 'node:test'
import { distanceBetweenCoordinatesKm, recommendRescueTeams } from './rescueTeamRecommendations.js'

const incident = {
  id: 'INC-1',
  name: 'Warehouse fire',
  type: 'Fire',
  severity: 'Critical',
  affectedPeople: 18,
  coordinates: { lat: 14.44, lng: 79.98 },
}

const vehicles = [
  {
    id: 'FIRE-1',
    team: 'Fire Alpha',
    type: 'Fire Engine',
    status: 'Available',
    assignedIncident: null,
    coordinates: { lat: 14.45, lng: 79.98 },
  },
  {
    id: 'MED-1',
    team: 'Medical Bravo',
    type: 'Ambulance',
    status: 'Available',
    assignedIncident: null,
    coordinates: { lat: 14.5, lng: 79.98 },
  },
  {
    id: 'FIRE-2',
    team: 'Fire Busy',
    type: 'Fire Engine',
    status: 'On Duty',
    assignedIncident: 'INC-2',
    coordinates: { lat: 14.44, lng: 79.98 },
  },
]

test('recommends available capable teams and explains severity, capacity, equipment, and stored proximity', () => {
  const recommendations = recommendRescueTeams({ incident, vehicles })
  assert.equal(recommendations.length, 2)
  assert.equal(recommendations[0].teamName, 'Fire Alpha')
  assert.ok(recommendations[0].rationale.some((reason) => reason.includes('Critical')))
  assert.ok(recommendations[0].rationale.some((reason) => reason.includes('18 people')))
  assert.ok(recommendations[0].rationale.some((reason) => reason.includes('fire response')))
  assert.ok(recommendations[0].rationale.some((reason) => reason.includes('stored coordinates')))
  assert.ok(recommendations.every((recommendation) => recommendation.teamName !== 'Fire Busy'))
})

test('filters teams with existing assignments and does not invent a distance when coordinates are unavailable', () => {
  const recommendations = recommendRescueTeams({
    incident: { ...incident, coordinates: { lat: 0, lng: 0 } },
    vehicles: [vehicles[0]],
    assignments: [{ incidentId: 'INC-OTHER', vehicleId: 'FIRE-1', status: 'ASSIGNED' }],
  })
  assert.deepEqual(recommendations, [])
  assert.equal(distanceBetweenCoordinatesKm({ lat: 0, lng: 0 }, vehicles[0].coordinates), null)
})

test('reports unavailable proximity for teams without usable stored vehicle coordinates', () => {
  const recommendations = recommendRescueTeams({
    incident: { ...incident, coordinates: { lat: 0, lng: 0 } },
    vehicles: [{ ...vehicles[0], coordinates: { lat: 0, lng: 0 } }],
  })
  assert.equal(recommendations[0].distanceKm, null)
  assert.ok(recommendations[0].rationale.some((reason) => reason.includes('Proximity unavailable')))
})
