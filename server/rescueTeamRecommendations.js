const severityWeights = { Critical: 4, High: 3, Moderate: 2, Low: 1 }
const activeAssignmentStatuses = new Set(['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED'])

const usableCoordinates = (coordinates) => (
  coordinates
  && Number.isFinite(coordinates.lat)
  && coordinates.lat >= -90 && coordinates.lat <= 90
  && Number.isFinite(coordinates.lng)
  && coordinates.lng >= -180 && coordinates.lng <= 180
  && !(coordinates.lat === 0 && coordinates.lng === 0)
)

export const distanceBetweenCoordinatesKm = (first, second) => {
  if (!usableCoordinates(first) || !usableCoordinates(second)) return null
  const radians = (degrees) => degrees * Math.PI / 180
  const latitudeDelta = radians(second.lat - first.lat)
  const longitudeDelta = radians(second.lng - first.lng)
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(first.lat)) * Math.cos(radians(second.lat))
    * Math.sin(longitudeDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const capabilityNeeds = (incident) => {
  const text = `${incident.name} ${incident.type}`.toLowerCase()
  const needs = []
  if (/fire|burn/.test(text)) needs.push({ name: 'fire response', pattern: /fire|engine|ladder|tender/ })
  if (/flood|water|river/.test(text)) needs.push({ name: 'water rescue', pattern: /boat|water|flood|raft/ })
  if (/collapse|building|structur/.test(text)) needs.push({ name: 'structural rescue', pattern: /rescue|crane|heavy|stabil/ })
  if (/medical|injur|accident|crash/.test(text)) needs.push({ name: 'medical response', pattern: /medical|ambulance|medic|health/ })
  if (incident.severity === 'Critical' || incident.severity === 'High' || incident.affectedPeople >= 10) {
    needs.push({ name: 'high-capacity response', pattern: /heavy|rescue|ambulance|medical|boat|team/ })
  }
  return needs
}

export const recommendRescueTeams = ({ incident, vehicles, assignments = [] }) => {
  const busyVehicleIds = new Set(assignments
    .filter((assignment) => activeAssignmentStatuses.has(assignment.status))
    .map((assignment) => assignment.vehicleId))
  const activeIncidentAssignments = new Set(assignments
    .filter((assignment) => activeAssignmentStatuses.has(assignment.status))
    .map((assignment) => assignment.incidentId))
  const needs = capabilityNeeds(incident)
  const available = vehicles.filter((vehicle) => (
    vehicle.status === 'Available'
    && !vehicle.assignedIncident
    && !busyVehicleIds.has(vehicle.id)
  ))
  const teams = new Map()

  for (const vehicle of available) {
    if (!vehicle.team?.trim()) continue
    const teamVehicles = teams.get(vehicle.team) ?? []
    teamVehicles.push(vehicle)
    teams.set(vehicle.team, teamVehicles)
  }

  return [...teams.entries()].map(([teamName, teamVehicles]) => {
    const rankVehicle = (candidate) => {
      const equipment = candidate.type.toLowerCase()
      const matchedNeeds = needs.filter((need) => need.pattern.test(equipment)).length
      const distanceKm = distanceBetweenCoordinatesKm(incident.coordinates, candidate.coordinates)
      return { matchedNeeds, distanceKm }
    }
    const vehicle = [...teamVehicles].sort((left, right) => {
      const leftFit = rankVehicle(left)
      const rightFit = rankVehicle(right)
      if (leftFit.matchedNeeds !== rightFit.matchedNeeds) return rightFit.matchedNeeds - leftFit.matchedNeeds
      if (leftFit.distanceKm === null) return rightFit.distanceKm === null ? 0 : 1
      if (rightFit.distanceKm === null) return -1
      return leftFit.distanceKm - rightFit.distanceKm
    })[0]
    const capabilities = [vehicle.type].filter(Boolean)
    const capabilityText = capabilities.join(' ').toLowerCase()
    const matchedNeeds = needs.filter((need) => need.pattern.test(capabilityText))
    const distanceKm = distanceBetweenCoordinatesKm(incident.coordinates, vehicle.coordinates)
    const reasons = [
      `Available vehicle: ${vehicle.id} (${vehicle.type}).`,
      `Incident severity: ${incident.severity}; ${incident.affectedPeople} people reported affected.`,
      matchedNeeds.length
        ? `Recorded capabilities match ${matchedNeeds.map((need) => need.name).join(', ')}.`
        : `Recorded capabilities: ${capabilities.join(', ')}; no direct equipment match identified.`,
      distanceKm === null
        ? 'Proximity unavailable because a stored incident or vehicle coordinate is missing or unset.'
        : `Approximately ${distanceKm.toFixed(1)} km from stored coordinates; this is not a route or travel-time estimate.`,
      activeIncidentAssignments.has(incident.id)
        ? 'The incident has an existing active assignment; dispatcher review is required before adding another team.'
        : 'No active assignment is recorded for this incident.',
    ]
    const score = (severityWeights[incident.severity] ?? 1) * 10
      + Math.min(Math.max(incident.affectedPeople, 0), 100)
      + matchedNeeds.length * 15
      + (distanceKm === null ? 0 : Math.max(0, 20 - distanceKm))

    return {
      teamName,
      vehicleId: vehicle.id,
      vehicleType: vehicle.type,
      distanceKm,
      score: Math.round(score),
      rationale: reasons,
    }
  }).sort((left, right) => right.score - left.score)
}
