import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Activity, ShieldCheck, Wifi, WifiOff } from 'lucide-react'
import type { IncidentEventMarker } from './IncidentMap'
import { supabase } from '../lib/supabase'
import { clusterIncidents, upsertIncidentEvent } from '../services/incidentClustering.js'

export type IncidentEvent = IncidentEventMarker & {
  idempotencyKey: string
  simulated: boolean
  createdBy: string
  processingStatus: 'PENDING' | 'COMPLETED' | 'FAILED'
  verificationStatus: 'VERIFIED' | 'UNVERIFIED'
  verificationSource: 'MANUAL' | 'DEVELOPMENT_AUTO' | null
  verifiedBy: string | null
  verifiedAt: string | null
  updatedAt: string
  extractedDetails: {
    classificationBasis: string
    assistanceRequired: string
  } | null
}

type Props = {
  events: IncidentEvent[]
  setEvents: Dispatch<SetStateAction<IncidentEvent[]>>
  onVisibleEventIdsChange: (ids: string[]) => void
}

type StreamMessage = { event: 'snapshot' | 'incident'; data: string }
type ApiError = { error?: string }

const decodeSseBlock = (block: string): StreamMessage | null => {
  let event: StreamMessage['event'] = 'incident'
  const data: string[] = []
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim() as StreamMessage['event']
    } else if (line.startsWith('data:')) {
      data.push(line.slice(5).trimStart())
    }
  }
  return data.length ? { event, data: data.join('\n') } : null
}

async function readStream(response: Response, signal: AbortSignal, onMessage: (message: StreamMessage) => void) {
  if (!response.body) throw new Error('The live incident stream did not provide a readable response.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (done) return
      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() ?? ''
      for (const block of blocks) {
        const message = decodeSseBlock(block)
        if (message) onMessage(message)
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

const formatTimestamp = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

const verificationLabel = (event: IncidentEvent) => (
  event.verificationStatus === 'VERIFIED' ? 'Verified' : 'Unverified'
)

export function LiveIncidentDashboard({ events, setEvents, onVisibleEventIdsChange }: Props) {
  const [connection, setConnection] = useState<'connecting' | 'live' | 'reconnecting'>('connecting')
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [sourceFilter, setSourceFilter] = useState('All')
  const [verificationFilter, setVerificationFilter] = useState('All')
  const [radiusKm, setRadiusKm] = useState(5)
  const [windowMinutes, setWindowMinutes] = useState(30)
  const [busyEventId, setBusyEventId] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let reconnectDelay = 1000
    let active = true

    const connect = async () => {
      while (active && !signal.aborted) {
        try {
          if (!supabase) throw new Error('The configured sign-in service is unavailable.')
          const { data, error: sessionError } = await supabase.auth.getSession()
          if (sessionError) throw new Error(`Unable to verify your sign-in: ${sessionError.message}`)
          const token = data.session?.access_token
          if (!token) throw new Error('Sign in with an approved response-personnel account to receive live incidents.')

          const response = await fetch('/api/incident-events/stream', {
            headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
            signal,
          })
          if (!response.ok) {
            const body = await response.json().catch(() => ({})) as ApiError
            throw new Error(body.error || `Live incident connection failed (${response.status}).`)
          }

          let receivedSnapshot = false
          setConnection('live')
          setError('')
          reconnectDelay = 1000
          await readStream(response, signal, (message) => {
            try {
              const value = JSON.parse(message.data) as IncidentEvent | IncidentEvent[]
              if (message.event === 'snapshot') {
                receivedSnapshot = true
                setEvents((value as IncidentEvent[]).reduce<IncidentEvent[]>(
                  (next, event) => upsertIncidentEvent(next, event),
                  [],
                ))
              } else {
                setEvents((current) => upsertIncidentEvent(current, value as IncidentEvent))
              }
            } catch {
              setError('The live incident stream returned an invalid event. Reconnecting...')
            }
          })
          if (!receivedSnapshot && !signal.aborted) throw new Error('The live incident stream ended before its persisted snapshot arrived.')
          if (!signal.aborted) throw new Error('The live incident connection closed.')
        } catch (requestError) {
          if (signal.aborted) return
          setConnection('reconnecting')
          setError(requestError instanceof Error ? requestError.message : 'Live incident connection failed.')
          await new Promise((resolve) => window.setTimeout(resolve, reconnectDelay))
          reconnectDelay = Math.min(reconnectDelay * 2, 15_000)
        }
      }
    }

    void connect()
    return () => {
      active = false
      controller.abort()
    }
  }, [setEvents])

  const filteredEvents = useMemo(() => events.filter((event) => (
    (severityFilter === 'All' || event.severity === severityFilter)
    && (categoryFilter === 'All' || event.emergencyCategory === categoryFilter)
    && (sourceFilter === 'All' || event.sourceType === sourceFilter)
    && (verificationFilter === 'All' || event.verificationStatus === verificationFilter)
  )), [categoryFilter, events, severityFilter, sourceFilter, verificationFilter])

  useEffect(() => {
    onVisibleEventIdsChange(filteredEvents.map((event) => event.id))
  }, [filteredEvents, onVisibleEventIdsChange])

  const clustering = useMemo(() => clusterIncidents(filteredEvents, { radiusKm, windowMinutes }), [filteredEvents, radiusKm, windowMinutes])
  const categories = useMemo(() => (
    [...new Set(events.map((event) => event.emergencyCategory || 'Unknown'))].sort()
  ), [events])
  const updateVerification = async (event: IncidentEvent) => {
    setActionError('')
    setBusyEventId(event.id)
    try {
      if (!supabase) throw new Error('The configured sign-in service is unavailable.')
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw new Error(`Unable to verify your sign-in: ${sessionError.message}`)
      const token = data.session?.access_token
      if (!token) throw new Error('Your session expired. Sign in again to update incident verification.')
      const response = await fetch(`/api/incident-events/${encodeURIComponent(event.id)}/verification`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          verificationStatus: event.verificationStatus === 'VERIFIED' ? 'UNVERIFIED' : 'VERIFIED',
        }),
      })
      const body = await response.json() as IncidentEvent & ApiError
      if (!response.ok) throw new Error(body.error || `Verification update failed (${response.status}).`)
      setEvents((current) => upsertIncidentEvent(current, body))
    } catch (requestError) {
      setActionError(requestError instanceof Error ? requestError.message : 'Unable to update incident verification.')
    } finally {
      setBusyEventId('')
    }
  }

  return (
    <section className="app-panel mb-6 space-y-4 rounded-2xl p-4 sm:p-5" aria-labelledby="live-incidents-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan-800">
            <Activity className="h-4 w-4" /> Authorized live incident feed
          </div>
          <h2 id="live-incidents-title" className="mt-1 text-xl font-semibold text-slate-900">Incoming emergency reports</h2>
        </div>
        <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${connection === 'live' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`} role="status">
          {connection === 'live' ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
          {connection === 'live' ? 'Live connection' : connection === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
        </div>
      </div>

      {error ? <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}</p> : null}
      {actionError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{actionError}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <label className="text-xs font-semibold text-slate-600">
          Severity
          <select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm">
            <option>All</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Category
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm">
            <option>All</option>{categories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Source
          <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm">
            <option>All</option><option>CALL</option><option>SMS</option><option>REPORT</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Verification
          <select value={verificationFilter} onChange={(event) => setVerificationFilter(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm">
            <option>All</option><option value="VERIFIED">Verified</option><option value="UNVERIFIED">Unverified</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Cluster radius (km)
          <input type="number" min="0" max="100" step="0.5" value={radiusKm} onChange={(event) => setRadiusKm(Math.max(0, Number(event.target.value)))} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Time window (min)
          <input type="number" min="0" max="1440" step="5" value={windowMinutes} onChange={(event) => setWindowMinutes(Math.max(0, Number(event.target.value)))} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm" />
        </label>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-800">Geographic/time clusters</h3>
            <span className="text-xs text-slate-500">{clustering.clusters.length} clusters</span>
          </div>
          {clustering.clusters.length ? clustering.clusters.map((cluster) => (
            <article key={cluster.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">{cluster.eventCount} distinct incident{cluster.eventCount === 1 ? '' : 's'}</span>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-700">{cluster.severity ?? 'Unknown'} severity</span>
              </div>
              <div className="mt-1 text-sm text-slate-600">
                Affected people: {cluster.peopleAffected ?? 'Unknown'} · Categories: {Object.entries(cluster.categoryCounts).map(([category, count]) => `${category} (${count})`).join(', ')}
              </div>
              {!cluster.located ? <div className="mt-1 text-xs font-medium text-amber-800">Unlocated — no stored coordinates</div> : null}
              {cluster.possibleDuplicateIds.length > 0 ? <div className="mt-1 text-xs font-semibold text-orange-800">Possible duplicate — review separately; incidents have not been merged.</div> : null}
            </article>
          )) : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No incidents match the current filters.</p>}
        </div>
        <p className="self-end text-xs text-slate-500">
          Only stored coordinates are plotted on the dashboard map. Reports without coordinates remain in the incident list as unlocated.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-slate-800">Incident details</h3>
          <span className="text-xs text-slate-500">{filteredEvents.length} shown · events remain distinct</span>
        </div>
        {filteredEvents.length ? filteredEvents.map((event) => (
          <article key={event.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-800">{event.sourceType}</span>
                  {event.simulated ? <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">SIMULATED TEST — NOT REAL</span> : null}
                  <span className="font-semibold text-slate-900">{event.emergencyCategory ?? 'Unclassified'} · {event.severity ?? 'Unknown'}</span>
                  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${event.verificationStatus === 'VERIFIED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{verificationLabel(event)}</span>
                  {clustering.possibleDuplicateIds.includes(event.id) ? <span className="rounded-full bg-orange-100 px-2 py-1 text-xs font-semibold text-orange-900">Possible duplicate — review</span> : null}
                </div>
                <p className="mt-2 text-sm font-medium text-slate-700">{event.location || 'Unknown location'}{event.latitude === null || event.longitude === null ? ' · Unlocated' : ''}</p>
              </div>
              <time className="text-xs text-slate-500">{formatTimestamp(event.receivedAt)}</time>
            </div>
            <p className="mt-2 text-sm text-slate-700">{event.content}</p>
            <p className="mt-1 text-xs text-slate-600">
              Affected: {event.peopleAffected ?? 'Unknown'} · Processing: {event.processingStatus} · Coordinates: {event.latitude ?? '—'}, {event.longitude ?? '—'}
            </p>
            {event.extractedDetails ? (
              <p className="mt-2 text-xs text-slate-600">
                Analysis: {event.extractedDetails.assistanceRequired}. {event.extractedDetails.classificationBasis}
              </p>
            ) : null}
            {event.verificationStatus === 'VERIFIED' && event.verifiedAt ? (
              <p className="mt-1 text-xs text-slate-500">
                {event.verificationSource === 'DEVELOPMENT_AUTO'
                  ? 'Automatically verified in development'
                  : `Manually verified by authorized user ${event.verifiedBy ?? ''}`} at {formatTimestamp(event.verifiedAt)}
              </p>
            ) : null}
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => void updateVerification(event)}
                disabled={busyEventId === event.id}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {busyEventId === event.id ? 'Saving…' : event.verificationStatus === 'VERIFIED' ? 'Mark unverified' : 'Mark verified'}
              </button>
            </div>
          </article>
        )) : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No live incidents are available yet. New persisted reports will appear here automatically.</p>}
      </div>
    </section>
  )
}
