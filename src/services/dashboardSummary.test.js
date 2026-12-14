import assert from 'node:assert/strict'
import test from 'node:test'
import { getDashboardSummaryValues } from './dashboardSummary.js'

test('dashboard summary reflects the supplied persisted operational records', () => {
  const reports = [
    { affectedPeople: 7 },
    { affectedPeople: 4 },
  ]
  const incidents = [
    { status: 'Active' },
    { status: 'Contained' },
    { status: 'Responding' },
  ]
  const vehicles = [
    { status: 'Available' },
    { status: 'Available' },
    { status: 'On Duty' },
  ]
  const hospitals = [
    { status: 'Ready' },
    { status: 'Limited' },
    { status: 'Ready' },
  ]

  assert.deepEqual(
    getDashboardSummaryValues(reports, incidents, vehicles, hospitals),
    {
      totalIncidents: 2,
      activeDisasters: 2,
      peopleReportedAffected: 11,
      vehiclesAvailable: 2,
      hospitalsReady: 2,
    },
  )

  reports.pop()
  incidents.pop()
  vehicles.pop()
  hospitals.pop()
  assert.deepEqual(
    getDashboardSummaryValues(reports, incidents, vehicles, hospitals),
    {
      totalIncidents: 1,
      activeDisasters: 1,
      peopleReportedAffected: 7,
      vehiclesAvailable: 2,
      hospitalsReady: 1,
    },
  )
})
