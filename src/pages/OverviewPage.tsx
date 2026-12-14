import {
  Activity,
  Ambulance,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Gauge,
  Hospital,
  MapPinned,
  ShieldCheck,
  XCircle,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { IncidentMap } from '../components/IncidentMap'
import type { IncidentEventMarker } from '../components/IncidentMap'
import { StatCard } from '../components/StatCard'
import { SeverityBadge } from '../components/SeverityBadge'
import { getDashboardSummaryValues } from '../services/dashboardSummary.js'
import { getReportTrend, getVehicleSummary } from '../services/appData'
import { demoResourceAssignments, recentActivity } from '../data/sampleData'
import type { DisasterIncident, EmergencyReport, Hospital as HospitalType, RescueVehicle } from '../types'
import type { AuthorizationRequest } from '../types/auth'

type Props = {
  reports: EmergencyReport[]
  incidents: DisasterIncident[]
  incidentEvents: IncidentEventMarker[]
  visibleIncidentEventIds: string[]
  vehicles: RescueVehicle[]
  hospitals: HospitalType[]
  requests: AuthorizationRequest[]
  isSuperAdmin: boolean
  onOpenAuthorizationReview: () => void
  onApprove: (requestId: string) => Promise<{ ok: boolean; message?: string }>
  onReject: (requestId: string, reason: string) => Promise<{ ok: boolean; message?: string }>
}

export function OverviewPage({ reports, incidents, incidentEvents, visibleIncidentEventIds, vehicles, hospitals, requests, isSuperAdmin, onOpenAuthorizationReview, onApprove, onReject }: Props) {
  const [selectedIncidentId, setSelectedIncidentId] = useState(incidents[0]?.id ?? '')
  const selectedIncident = incidents.find((incident) => incident.id === selectedIncidentId) ?? incidents[0]
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({})
  const [reviewMessage, setReviewMessage] = useState('')
  const [busyRequestId, setBusyRequestId] = useState('')

  const pendingRequests = useMemo(
    () => requests.filter((request) => request.status === 'PENDING'),
    [requests],
  )

  const stats = useMemo(() => {
    const vehicleSummary = getVehicleSummary(vehicles)
    const badReports = reports.filter((report) => report.severity === 'Critical' || report.severity === 'High')
    const summary = getDashboardSummaryValues(reports, incidents, vehicles, hospitals)

    return [
      { title: 'Total Incidents', value: String(summary.totalIncidents), change: 'Persisted incident reports', icon: <BellRing className="h-5 w-5" />, accent: 'cyan' as const },
      { title: 'Active Disasters', value: String(summary.activeDisasters), change: `${badReports.length} high priority reports`, icon: <Activity className="h-5 w-5" />, accent: 'red' as const },
      { title: 'People Reported Affected', value: String(summary.peopleReportedAffected), change: 'Across reported incidents', icon: <Users className="h-5 w-5" />, accent: 'navy' as const },
      { title: 'Vehicles Available', value: String(summary.vehiclesAvailable), change: `${vehicleSummary.onDuty} on duty`, icon: <Ambulance className="h-5 w-5" />, accent: 'emerald' as const },
      { title: 'Hospitals Ready', value: String(summary.hospitalsReady), change: 'Ready status', icon: <Hospital className="h-5 w-5" />, accent: 'cyan' as const },
    ]
  }, [reports, incidents, vehicles, hospitals])

  const trend = getReportTrend(reports)
  const criticalIncidents = incidents.filter((incident) => incident.severity === 'Critical' || incident.severity === 'High')

  const approveRequest = async (requestId: string) => {
    setBusyRequestId(requestId)
    const result = await onApprove(requestId)
    setReviewMessage(result.message || (result.ok ? 'Invitation sent successfully. The applicant can now set their password.' : 'Approval failed.'))
    setBusyRequestId('')
  }

  const rejectRequest = async (requestId: string, reason: string) => {
    setBusyRequestId(requestId)
    const result = await onReject(requestId, reason)
    setReviewMessage(result.message || (result.ok ? 'Authorization request rejected.' : 'Rejection failed.'))
    setBusyRequestId('')
  }

  return (
    <div className="flex flex-col gap-6">
      {isSuperAdmin ? (
        <div className="app-panel order-10 rounded-2xl p-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-cyan-600" />
              Pending authorization requests
            </div>
            <button
              type="button"
              onClick={onOpenAuthorizationReview}
              className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-700 transition hover:bg-cyan-100"
            >
              Review {pendingRequests.length} request{pendingRequests.length === 1 ? '' : 's'}
            </button>
          </div>

          {reviewMessage ? <div role="status" className="mb-3 rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-sm text-cyan-900">{reviewMessage}</div> : null}

          {pendingRequests.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              No pending authorization requests at this time.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Requester</th>
                    <th className="px-3 py-2">Organization</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingRequests.slice(0, 4).map((request) => (
                    <tr key={request.id} className="border-t border-slate-200 align-top">
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-800">{request.fullName}</div>
                        <div className="text-xs text-slate-500">{request.officialEmail}</div>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{request.organization}</td>
                      <td className="px-3 py-3 text-slate-700">{request.requestedRole}</td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700">
                          {request.status}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void approveRequest(request.id)}
                            disabled={busyRequestId === request.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {busyRequestId === request.id ? 'Processing...' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void rejectRequest(request.id, rejectionReasons[request.id] || 'Request did not meet district authorization criteria.')}
                            disabled={busyRequestId === request.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                        <input
                          value={rejectionReasons[request.id] ?? ''}
                          onChange={(event) => setRejectionReasons((current) => ({ ...current, [request.id]: event.target.value }))}
                          placeholder="Rejection reason"
                          className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => (
          <StatCard key={stat.title} {...stat} />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.7fr_0.9fr]">
        <div className="app-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="eyebrow">Disaster overview</div>
              <div className="text-lg font-semibold text-slate-900">Live Incident Map</div>
            </div>
          </div>
          <IncidentMap
            incidents={incidents}
            incidentEvents={incidentEvents.filter((event): event is IncidentEventMarker & { latitude: number; longitude: number } => (
              visibleIncidentEventIds.includes(event.id)
              && Number.isFinite(event.latitude) && Number.isFinite(event.longitude)
            ))}
            hospitals={hospitals}
            vehicles={vehicles}
            selectedIncidentId={selectedIncidentId}
            onIncidentSelect={setSelectedIncidentId}
          />
        </div>

        <div className="app-panel rounded-2xl p-4">
          <div className="eyebrow">Selected incident</div>
          {selectedIncident ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xl font-semibold text-slate-900">{selectedIncident.name}</div>
                <SeverityBadge severity={selectedIncident.severity} />
              </div>
              <div className="text-sm text-slate-500">{selectedIncident.location}</div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Affected</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">{selectedIncident.affectedPeople}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Status</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">{selectedIncident.status}</div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Assigned resources</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(selectedIncident.assignedResources ?? []).map((resource) => (
                    <span key={resource} className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-1 text-xs font-medium text-cyan-700">
                      {resource}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-8 text-sm text-slate-500">Select a disaster marker to view its details.</div>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="app-panel rounded-2xl p-4">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <ClipboardList className="h-5 w-5 text-cyan-600" />
              Active incident reports
            </div>
            <div className="text-xs text-slate-500">Last 48h</div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Incident</th>
                  <th className="px-3 py-2">Severity</th>
                  <th className="px-3 py-2">People</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((incident) => (
                  <tr key={incident.id} className="border-t border-slate-200">
                    <td className="px-3 py-2 font-medium text-slate-700">{incident.name}</td>
                    <td className="px-3 py-2"><SeverityBadge severity={incident.severity} /></td>
                    <td className="px-3 py-2">{incident.affectedPeople}</td>
                    <td className="px-3 py-2 text-slate-500">{incident.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-4">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Gauge className="h-5 w-5 text-emerald-600" />
            Operational priority
          </div>
          <div className="space-y-3">
            {criticalIncidents.map((incident) => (
              <div key={incident.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium text-slate-800">{incident.name}</div>
                  <SeverityBadge severity={incident.severity} />
                </div>
                <div className="mt-2 text-sm text-slate-600">{incident.location}</div>
              </div>
            ))}
            {demoResourceAssignments.map((resource) => (
              <div key={`${resource.incidentId}-${resource.label}`} className="rounded-2xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-800">{resource.label}</div>
                    <div className="text-xs text-slate-500">{resource.type}</div>
                  </div>
                  <span className="rounded-full bg-cyan-50 px-2 py-1 text-[11px] font-semibold text-cyan-700">{resource.status}</span>
                </div>
                <div className="mt-2 text-xs text-slate-500">Qty {resource.qty}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="app-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Ambulance className="h-5 w-5 text-cyan-600" />
            Rescue vehicle status
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {vehicles.map((vehicle) => (
              <div key={vehicle.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900">{vehicle.id}</div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${vehicle.status === 'Available' ? 'bg-emerald-100 text-emerald-700' : vehicle.status === 'On Duty' ? 'bg-cyan-100 text-cyan-700' : 'bg-orange-100 text-orange-700'}`}>
                    {vehicle.status}
                  </span>
                </div>
                <div className="mt-2 text-sm text-slate-500">{vehicle.type} · {vehicle.team}</div>
                <div className="mt-2 text-xs text-slate-500">ETA {vehicle.estimatedArrival}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="app-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Hospital className="h-5 w-5 text-emerald-600" />
            Hospital capacity summary
          </div>
          <div className="space-y-3">
            {hospitals.map((hospital) => (
              <div key={hospital.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <div className="font-medium text-slate-800">{hospital.name}</div>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{hospital.status}</span>
                </div>
                <div className="mt-2 text-sm text-slate-500">{hospital.city} · {hospital.availableCapacity} available</div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-cyan-500" style={{ width: `${Math.max(10, (hospital.currentOccupancy / hospital.totalCapacity) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
        <div className="app-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-cyan-600" />
            Emergency report statistics
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" stroke="#64748B" />
                <YAxis allowDecimals={false} stroke="#64748B" />
                <Tooltip />
                <Bar dataKey="reports" fill="#25C8DF" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <MapPinned className="h-5 w-5 text-amber-600" />
            Recent activity
          </div>
          <div className="space-y-3">
            {recentActivity.map((activity) => (
              <div key={activity.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium text-slate-800">{activity.title}</div>
                  <span className="text-[11px] uppercase tracking-[0.18em] text-slate-400">{activity.time}</span>
                </div>
                <div className="mt-1 text-sm text-slate-500">{activity.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
