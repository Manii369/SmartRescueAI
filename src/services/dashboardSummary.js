export const getDashboardSummaryValues = (reports, incidents, vehicles, hospitals) => ({
  totalIncidents: reports.length,
  activeDisasters: incidents.filter((incident) => incident.status !== 'Contained').length,
  peopleReportedAffected: reports.reduce((total, report) => total + report.affectedPeople, 0),
  vehiclesAvailable: vehicles.filter((vehicle) => vehicle.status === 'Available').length,
  hospitalsReady: hospitals.filter((hospital) => hospital.status === 'Ready').length,
})
