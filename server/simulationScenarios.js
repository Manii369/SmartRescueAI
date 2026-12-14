const defaultCoordinates = [
  { latitude: 14.4426, longitude: 79.9865 },
  { latitude: 14.446, longitude: 79.991 },
  { latitude: 14.438, longitude: 79.98 },
]

const scenarios = [
  {
    sourceType: 'CALL',
    location: 'SYNTHETIC TEST LOCATION 1 - Riverside Ward',
    content: 'SIMULATED TEST CALL: Flooding near Riverside Ward. Two people are trapped and need rescue assistance.',
  },
  {
    sourceType: 'SMS',
    location: 'SYNTHETIC TEST LOCATION 2 - Central Bridge',
    content: 'SIMULATED TEST SMS: Road accident near Central Bridge. Five people are stranded and need assistance.',
  },
  {
    sourceType: 'REPORT',
    location: 'SYNTHETIC TEST LOCATION 3 - Hill Street',
    content: 'SIMULATED TEST REPORT: Building collapse at Hill Street. Three people are injured and require medical assistance.',
  },
]

export const createSimulationScenarios = (environment = process.env) => scenarios.map((scenario, index) => {
  const defaultValue = defaultCoordinates[index]
  const latitudeKey = `INCIDENT_SIMULATION_TEST_${index + 1}_LAT`
  const longitudeKey = `INCIDENT_SIMULATION_TEST_${index + 1}_LNG`
  const configuredLatitude = environment[latitudeKey]
  const configuredLongitude = environment[longitudeKey]
  const hasLatitude = configuredLatitude !== undefined && configuredLatitude !== ''
  const hasLongitude = configuredLongitude !== undefined && configuredLongitude !== ''
  if (hasLatitude !== hasLongitude) {
    throw new Error(`Both ${latitudeKey} and ${longitudeKey} must be configured together.`)
  }
  const latitude = hasLatitude ? Number(configuredLatitude) : defaultValue.latitude
  const longitude = hasLongitude ? Number(configuredLongitude) : defaultValue.longitude
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error(`Simulation test coordinates for location ${index + 1} must be finite numbers.`)
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new Error(`Simulation test coordinates for location ${index + 1} are outside valid latitude/longitude ranges.`)
  }
  return { ...scenario, latitude, longitude, simulated: true }
})
