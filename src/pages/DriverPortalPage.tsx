import { useCallback, useEffect, useState } from 'react'
import { MapPinned, Radio, ShieldCheck } from 'lucide-react'
import type { RescueAssignmentStatus } from '../types'
import {
  authorizedRescueRequest,
  streamRescueAssignments,
} from '../services/rescueAssignments'
import type { DriverAssignment } from '../services/rescueAssignments'

const nextDriverStatus: Partial<Record<RescueAssignmentStatus, RescueAssignmentStatus>> = {
  ASSIGNED: 'ACCEPTED',
  ACCEPTED: 'EN_ROUTE',
  EN_ROUTE: 'ARRIVED',
  ARRIVED: 'COMPLETED',
}

const statusAction: Partial<Record<RescueAssignmentStatus, string>> = {
  ASSIGNED: 'Accept assignment',
  ACCEPTED: 'Mark en route',
  EN_ROUTE: 'Mark arrived',
  ARRIVED: 'Mark completed',
}

export function DriverPortalPage() {
  const [assignments, setAssignments] = useState<DriverAssignment[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [connection, setConnection] = useState('Connecting to assignment updates…')

  const loadAssignments = useCallback(async () => {
    try {
      const records = await authorizedRescueRequest<DriverAssignment[]>('/api/driver/assignments')
      setAssignments(records)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load your assignments.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    void authorizedRescueRequest<DriverAssignment[]>('/api/driver/assignments')
      .then((records) => {
        if (active) {
          setAssignments(records)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load your assignments.')
      })
      .finally(() => { if (active) setLoading(false) })
    void streamRescueAssignments(
      controller.signal,
      () => { void loadAssignments(); setConnection('Live assignment updates') },
      () => { void loadAssignments(); setConnection('Live assignment updates') },
    ).catch((streamError: unknown) => {
      if (!controller.signal.aborted) {
        setConnection('Live updates unavailable; refresh to check assignment status')
        setError(streamError instanceof Error ? streamError.message : 'Assignment updates are unavailable.')
      }
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [loadAssignments])

  const updateStatus = async (assignment: DriverAssignment) => {
    const status = nextDriverStatus[assignment.status]
    if (!status) return
    setBusyId(assignment.id)
    setError('')
    try {
      const updated = await authorizedRescueRequest<DriverAssignment>(
        `/api/driver/assignments/${encodeURIComponent(assignment.id)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
      )
      setAssignments((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update assignment status.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="space-y-5" aria-labelledby="driver-portal-title">
      <header className="app-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan-800">
              <ShieldCheck className="h-4 w-4" /> Authorized rescue operator
            </div>
            <h1 id="driver-portal-title" className="mt-1 text-2xl font-semibold text-slate-900">Driver portal</h1>
            <p className="mt-1 text-sm text-slate-600">Only assignments linked to your approved operator account are shown.</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800" role="status">
            <Radio className="h-4 w-4" /> {connection}
          </div>
        </div>
      </header>

      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {loading ? <p className="app-panel rounded-xl p-4 text-sm text-slate-600">Loading your assigned incidents…</p> : null}
      {!loading && assignments.length === 0 ? (
        <p className="app-panel rounded-xl p-5 text-sm text-slate-600">You have no assignments from dispatch at this time.</p>
      ) : null}

      <div className="space-y-4">
        {assignments.map((assignment) => (
          <article key={assignment.id} className="app-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">{assignment.incident.name}</h2>
                  <span className="rounded-full bg-cyan-100 px-2.5 py-1 text-xs font-bold text-cyan-900">{assignment.status.replaceAll('_', ' ')}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{assignment.incident.type} · {assignment.incident.severity}</p>
              </div>
              <div className="text-right text-sm text-slate-600">
                <div>{assignment.teamName} · {assignment.vehicle.type} ({assignment.vehicle.id})</div>
                <div>Reported affected: {assignment.incident.affectedPeople}</div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Incident location</div>
                <div className="mt-1 font-medium text-slate-800">{assignment.incident.location}</div>
                {Number.isFinite(assignment.incident.coordinates?.lat)
                && Number.isFinite(assignment.incident.coordinates?.lng)
                && !(assignment.incident.coordinates.lat === 0 && assignment.incident.coordinates.lng === 0) ? (
                  <div className="mt-1 text-xs text-slate-500">
                    Stored coordinates: {assignment.incident.coordinates.lat}, {assignment.incident.coordinates.lng}
                  </div>
                ) : <div className="mt-1 text-xs text-amber-800">No verified incident coordinates are stored.</div>}
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-900">
                  <MapPinned className="h-4 w-4" /> Route guidance unavailable
                </div>
                <p className="mt-1 text-sm text-amber-900">{assignment.routeGuidance.message}</p>
                <p className="mt-1 text-xs text-amber-800">
                  {assignment.vehicle.destination ? `Dispatch destination: ${assignment.vehicle.destination}.` : 'No destination guidance is available.'}
                  {' '}No live GPS, traffic, or road-closure data is provided.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">Assignment updated {new Date(assignment.updatedAt).toLocaleString()}</p>
              {statusAction[assignment.status] ? (
                <button
                  type="button"
                  onClick={() => void updateStatus(assignment)}
                  disabled={busyId === assignment.id}
                  className="rounded-lg bg-[#102B4E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A1D35] disabled:opacity-60"
                >
                  {busyId === assignment.id ? 'Updating…' : statusAction[assignment.status]}
                </button>
              ) : <span className="text-sm font-semibold text-emerald-700">Assignment completed</span>}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
