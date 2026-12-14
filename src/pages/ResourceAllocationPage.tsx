import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, CheckCircle2, Radio, ShieldCheck } from 'lucide-react'
import type { DisasterIncident, RescueAssignment, RescueDriver, RescueVehicle } from '../types'
import { authorizedRescueRequest, streamRescueAssignments } from '../services/rescueAssignments'

type Props = {
  incidents: DisasterIncident[]
  vehicles: RescueVehicle[]
  canDispatch?: boolean
  onVehiclesChange?: (vehicles: RescueVehicle[]) => void
}

const upsertAssignment = (current: RescueAssignment[], assignment: RescueAssignment) => [
  assignment,
  ...current.filter((item) => item.id !== assignment.id),
]

export function ResourceAllocationPage({
  incidents,
  vehicles,
  canDispatch = false,
  onVehiclesChange,
}: Props) {
  const [selectedIncidentId, setSelectedIncidentId] = useState(incidents[0]?.id ?? '')
  const [assignments, setAssignments] = useState<RescueAssignment[]>([])
  const [drivers, setDrivers] = useState<RescueDriver[]>([])
  const [driverByAssignment, setDriverByAssignment] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedIncident = useMemo(
    () => incidents.find((incident) => incident.id === selectedIncidentId) ?? incidents[0],
    [incidents, selectedIncidentId],
  )

  const refreshVehicles = useCallback(async () => {
    const currentVehicles = await authorizedRescueRequest<RescueVehicle[]>('/api/vehicles')
    onVehiclesChange?.(currentVehicles)
  }, [onVehiclesChange])
  const syncVehicles = useCallback(() => {
    void refreshVehicles().catch((requestError: unknown) => {
      setError(requestError instanceof Error ? requestError.message : 'Unable to refresh vehicle availability.')
    })
  }, [refreshVehicles])

  useEffect(() => {
    if (!canDispatch) return
    let active = true
    const controller = new AbortController()
    Promise.all([
      authorizedRescueRequest<RescueAssignment[]>('/api/dispatch/assignments'),
      authorizedRescueRequest<RescueDriver[]>('/api/dispatch/drivers'),
      authorizedRescueRequest<RescueVehicle[]>('/api/vehicles'),
    ])
      .then(([loadedAssignments, loadedDrivers, currentVehicles]) => {
        if (!active) return
        setAssignments(loadedAssignments)
        setDrivers(loadedDrivers)
        onVehiclesChange?.(currentVehicles)
        setError('')
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load dispatch records.')
      })
      .finally(() => { if (active) setLoading(false) })

    void streamRescueAssignments(
      controller.signal,
      (snapshot) => {
        if (active) {
          setAssignments(snapshot)
          syncVehicles()
        }
      },
      (assignment) => {
        if (active) {
          setAssignments((current) => upsertAssignment(current, assignment))
          syncVehicles()
        }
      },
    ).catch((requestError: unknown) => {
      if (active && !controller.signal.aborted) {
        setError(requestError instanceof Error ? requestError.message : 'Assignment updates are unavailable.')
      }
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [canDispatch, onVehiclesChange, syncVehicles])

  const recommendTeams = async () => {
    if (!selectedIncident) return
    setError('')
    setNotice('')
    setBusy('recommend')
    try {
      const result = await authorizedRescueRequest<{ recommendations: RescueAssignment[] }>('/api/dispatch/recommendations', {
        method: 'POST',
        body: JSON.stringify({ incidentId: selectedIncident.id }),
      })
      setAssignments((current) => result.recommendations.reduce(upsertAssignment, current))
      setNotice(result.recommendations.length
        ? `${result.recommendations.length} available team recommendation${result.recommendations.length === 1 ? '' : 's'} saved for dispatcher review. No team was dispatched.`
        : 'No available rescue team matches this incident at this time.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create team recommendations.')
    } finally {
      setBusy('')
    }
  }

  const confirmAssignment = async (assignmentId: string) => {
    const driverUserId = driverByAssignment[assignmentId]
    if (!driverUserId) {
      setError('Select an approved rescue operator before confirming this assignment.')
      return
    }
    setError('')
    setNotice('')
    setBusy(assignmentId)
    try {
      const assigned = await authorizedRescueRequest<RescueAssignment>(`/api/dispatch/assignments/${encodeURIComponent(assignmentId)}/assign`, {
        method: 'POST',
        body: JSON.stringify({ driverUserId }),
      })
      setAssignments((current) => upsertAssignment(current, assigned))
      await refreshVehicles()
      setNotice(`Assignment confirmed for ${assigned.teamName}. The driver can now accept it in the driver portal.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to confirm this assignment.')
    } finally {
      setBusy('')
    }
  }

  if (!canDispatch) {
    return (
      <section className="app-panel rounded-2xl p-5">
        <h2 className="text-lg font-semibold text-slate-900">Rescue team dispatch</h2>
        <p className="mt-2 text-sm text-slate-600">Dispatcher authorization is required to view recommendations and assignments.</p>
      </section>
    )
  }

  return (
    <section className="app-panel space-y-5 rounded-2xl p-4 sm:p-5" aria-labelledby="dispatch-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan-800">
            <Radio className="h-4 w-4" /> Dispatcher controlled
          </div>
          <h2 id="dispatch-title" className="mt-1 text-xl font-semibold text-slate-900">Rescue team recommendations</h2>
          <p className="mt-1 text-sm text-slate-600">Recommendations use recorded vehicle capabilities, availability, incident details, and stored coordinates. They never dispatch automatically.</p>
        </div>
        <div role="status" className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
          <Activity className="h-4 w-4" /> Live assignment updates
        </div>
      </div>

      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-sm text-cyan-900">{notice}</p> : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex-1 text-sm font-medium text-slate-700">
          Incident
          <select
            value={selectedIncident?.id ?? ''}
            onChange={(event) => setSelectedIncidentId(event.target.value)}
            className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          >
            {incidents.map((incident) => <option key={incident.id} value={incident.id}>{incident.name} · {incident.severity}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void recommendTeams()}
          disabled={busy === 'recommend' || !selectedIncident}
          className="self-end rounded-xl bg-[#102B4E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A1D35] disabled:opacity-60"
        >
          {busy === 'recommend' ? 'Finding available teams…' : 'Recommend teams'}
        </button>
      </div>

      {selectedIncident ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          {selectedIncident.name} · {selectedIncident.severity} · {selectedIncident.affectedPeople} people reported affected · {selectedIncident.location}
        </p>
      ) : <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No persisted incidents are available.</p>}

      {loading ? <p className="text-sm text-slate-500">Loading persisted assignment records…</p> : null}
      {assignments.length ? (
        <div className="space-y-3">
          <h3 className="font-semibold text-slate-900">Saved recommendations and assignments</h3>
          {assignments.map((assignment) => {
            const incident = incidents.find((item) => item.id === assignment.incidentId)
            const vehicle = vehicles.find((item) => item.id === assignment.vehicleId)
            return (
              <article key={assignment.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{assignment.teamName} · {vehicle?.type ?? assignment.vehicleId}</div>
                    <div className="text-sm text-slate-600">{incident?.name ?? assignment.incidentId} · vehicle {assignment.vehicleId}</div>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${assignment.status === 'COMPLETED' ? 'bg-slate-100 text-slate-700' : 'bg-cyan-100 text-cyan-900'}`}>
                    {assignment.status.replaceAll('_', ' ')}
                  </span>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
                  {assignment.rationale.map((reason, index) => <li key={`${assignment.id}-${index}`}>{reason}</li>)}
                </ul>
                {assignment.status === 'RECOMMENDED' ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <label className="flex-1 text-xs font-semibold text-slate-600">
                      Assign to approved rescue operator
                      <select
                        value={driverByAssignment[assignment.id] ?? ''}
                        onChange={(event) => setDriverByAssignment((current) => ({ ...current, [assignment.id]: event.target.value }))}
                        className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm"
                      >
                        <option value="">Select driver</option>
                        {drivers.map((driver) => (
                          <option key={driver.id} value={driver.id}>
                            {driver.name}{driver.district ? ` · ${driver.district}` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => void confirmAssignment(assignment.id)}
                      disabled={busy === assignment.id}
                      className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" /> {busy === assignment.id ? 'Confirming…' : 'Confirm assignment'}
                    </button>
                  </div>
                ) : assignment.status === 'ASSIGNED' ? (
                  <p className="mt-3 text-xs text-slate-500"><ShieldCheck className="mr-1 inline h-4 w-4" />Confirmed by dispatcher. Awaiting driver acceptance.</p>
                ) : null}
              </article>
            )
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
          No persisted team recommendations yet. Choose an incident to generate candidates.
        </p>
      )}
    </section>
  )
}
