import type { DisasterIncident, EmergencyReport, Hospital, RescueVehicle, Severity } from '../types'

export const severityWeight: Record<Severity, number> = {
  Critical: 5,
  High: 4,
  Moderate: 3,
  Low: 1,
}

export const getSeverityColor = (severity: Severity) => {
  switch (severity) {
    case 'Critical':
      return 'bg-red-500 text-white'
    case 'High':
      return 'bg-red-400 text-white'
    case 'Moderate':
      return 'bg-cyan-500 text-white'
    default:
      return 'bg-blue-500 text-white'
  }
}

export const calculatePriorityScore = (incident: DisasterIncident, vehicleCount: number) => {
  const severityScore = severityWeight[incident.severity] * 26
  const affectedScore = Math.min(incident.affectedPeople * 2.5, 60)
  const arrivalScore = Math.max(0, 30 - (vehicleCount * 2))
  return Math.round(severityScore + affectedScore + arrivalScore)
}

export const buildPriorityList = (incidents: DisasterIncident[], vehicles: RescueVehicle[]) => {
  return incidents
    .map((incident) => {
      const relevantVehicles = vehicles.filter(
        (vehicle) => vehicle.status !== 'In Use' || vehicle.assignedIncident === incident.id,
      )
      return {
        incident,
        score: calculatePriorityScore(incident, relevantVehicles.length),
        formula: {
          severity: severityWeight[incident.severity] * 26,
          affected: Math.min(incident.affectedPeople * 2.5, 60),
          arrival: Math.max(0, 30 - (relevantVehicles.length * 2)),
        },
      }
    })
    .sort((a, b) => b.score - a.score)
}

export const loadStoredState = <T>(key: string, fallback: T): T => {
  try {
    const stored = window.localStorage.getItem(key)
    return stored ? (JSON.parse(stored) as T) : fallback
  } catch {
    return fallback
  }
}

export const persistState = <T>(key: string, value: T) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // No-op: browser storage is optional in the prototype.
  }
}

export const addIncidentResource = (
  incidents: DisasterIncident[],
  incidentId: string,
  resourceLabel: string,
) => {
  return incidents.map((incident) => {
    if (incident.id !== incidentId) {
      return incident
    }

    return {
      ...incident,
      assignedResources: [...new Set([...(incident.assignedResources || []), resourceLabel])],
      resources: [...new Set([...(incident.resources || []), resourceLabel])],
    }
  })
}

export const assignAllocation = (
  hospitals: Hospital[],
  hospitalId: string,
  additionalPatients: number,
) => {
  return hospitals.map((hospital) => {
    if (hospital.id !== hospitalId) return hospital

    const nextOccupancy = hospital.currentOccupancy + additionalPatients
    const nextAvailable = Math.max(0, hospital.totalCapacity - nextOccupancy)
    const nextStatus: Hospital['status'] = nextAvailable < 20 ? 'Limited' : 'Ready'

    return {
      ...hospital,
      currentOccupancy: nextOccupancy,
      availableCapacity: nextAvailable,
      injuredAllocated: hospital.injuredAllocated + additionalPatients,
      status: nextStatus,
    } as Hospital
  })
}

export const updateVehicleJourney = (
  vehicles: RescueVehicle[],
  vehicleId: string,
  destination: string,
  routeStatus: 'Clear' | 'Blocked' | 'Unknown',
) => {
  return vehicles.map((vehicle) => {
    if (vehicle.id !== vehicleId) {
      return vehicle
    }

    const nextStatus: RescueVehicle['status'] = 'On Duty'
    const nextJourneyStatus: RescueVehicle['journeyStatus'] = 'In Transit'

    return {
      ...vehicle,
      status: nextStatus,
      assignedIncident: vehicle.assignedIncident ?? 'Demo dispatch',
      destination,
      routeStatus,
      journeyStatus: nextJourneyStatus,
      estimatedArrival: routeStatus === 'Blocked' ? '14 min' : '7 min',
    } as RescueVehicle
  })
}

export const getIncidentById = (incidents: DisasterIncident[], incidentId?: string | null) =>
  incidents.find((incident) => incident.id === incidentId) ?? incidents[0]

export const addReport = (reports: EmergencyReport[], report: EmergencyReport) => [report, ...reports]

export const getReportTrend = (reports: EmergencyReport[]) => {
  const counts = { Critical: 0, High: 0, Moderate: 0, Low: 0 }
  reports.forEach((report) => {
    counts[report.severity] += 1
  })

  return [
    { name: 'Critical', reports: counts.Critical },
    { name: 'High', reports: counts.High },
    { name: 'Moderate', reports: counts.Moderate },
    { name: 'Low', reports: counts.Low },
  ]
}

export const getVehicleSummary = (vehicles: RescueVehicle[]) => ({
  available: vehicles.filter((vehicle) => vehicle.status === 'Available').length,
  onDuty: vehicles.filter((vehicle) => vehicle.status === 'On Duty').length,
  inUse: vehicles.filter((vehicle) => vehicle.status === 'In Use').length,
})

export const getHospitalSummary = (hospitals: Hospital[]) => ({
  totalCapacity: hospitals.reduce((sum, hospital) => sum + hospital.totalCapacity, 0),
  available: hospitals.reduce((sum, hospital) => sum + hospital.availableCapacity, 0),
  occupied: hospitals.reduce((sum, hospital) => sum + hospital.currentOccupancy, 0),
})

export const getEmergencySummary = (reports: EmergencyReport[]) => ({
  total: reports.length,
  disasters: reports.filter((report) => report.severity === 'Critical' || report.severity === 'High').length,
  affected: reports.reduce((sum, report) => sum + report.affectedPeople, 0),
})

export const getMostUrgentIncident = (incidents: DisasterIncident[]) =>
  [...incidents].sort(
    (a, b) => severityWeight[b.severity] - severityWeight[a.severity] || b.affectedPeople - a.affectedPeople,
  )[0]

export const sortHospitalsByCapacity = (hospitals: Hospital[]) =>
  [...hospitals].sort((a, b) => b.availableCapacity - a.availableCapacity)

export const sortVehiclesByStatus = (vehicles: RescueVehicle[]) =>
  [...vehicles].sort((a, b) => {
    const order = { Available: 0, 'On Duty': 1, 'In Use': 2 }
    return order[a.status] - order[b.status]
  })
