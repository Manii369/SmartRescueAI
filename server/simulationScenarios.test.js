import assert from 'node:assert/strict'
import test from 'node:test'
import { createSimulationScenarios } from './simulationScenarios.js'

test('provides three clearly synthetic scenarios with valid, clustered test coordinates', () => {
  const scenarios = createSimulationScenarios({})
  assert.deepEqual(scenarios.map((scenario) => scenario.sourceType), ['CALL', 'SMS', 'REPORT'])
  assert.ok(scenarios.every((scenario) => scenario.simulated))
  assert.ok(scenarios.every((scenario) => scenario.location.startsWith('SYNTHETIC TEST LOCATION')))
  assert.ok(scenarios.every((scenario) => scenario.content.startsWith('SIMULATED TEST')))
  assert.ok(scenarios.every(({ latitude, longitude }) => (
    Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
  )))
})

test('allows per-location test coordinates to be configured', () => {
  const scenarios = createSimulationScenarios({
    INCIDENT_SIMULATION_TEST_2_LAT: '35.2',
    INCIDENT_SIMULATION_TEST_2_LNG: '-80.8',
  })
  assert.deepEqual(
    [scenarios[1].latitude, scenarios[1].longitude],
    [35.2, -80.8],
  )
})

test('rejects partial or out-of-range configured test coordinates', () => {
  assert.throws(
    () => createSimulationScenarios({ INCIDENT_SIMULATION_TEST_1_LAT: '14.4' }),
    /must be configured together/,
  )
  assert.throws(
    () => createSimulationScenarios({ INCIDENT_SIMULATION_TEST_1_LAT: '91', INCIDENT_SIMULATION_TEST_1_LNG: '80' }),
    /outside valid latitude\/longitude ranges/,
  )
})
