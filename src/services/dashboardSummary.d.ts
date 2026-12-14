import type { DisasterIncident, EmergencyReport, Hospital, RescueVehicle } from '../types'

export function getDashboardSummaryValues(
  reports: EmergencyReport[],
  incidents: DisasterIncident[],
  vehicles: RescueVehicle[],
  hospitals: Hospital[],
): {
  totalIncidents: number
  activeDisasters: number
  peopleReportedAffected: number
  vehiclesAvailable: number
  hospitalsReady: number
}
