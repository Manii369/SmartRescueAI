import { useCallback, useEffect, useState } from 'react'
import { Play, Radio, Square } from 'lucide-react'
import { supabase } from '../lib/supabase'

type IngestedEvent = {
  id: string
  sourceType: 'CALL' | 'SMS' | 'REPORT'
  content: string
  location: string
  latitude: number
  longitude: number
  receivedAt: string
  simulated: boolean
  processingStatus: string
  verificationStatus: 'VERIFIED' | 'UNVERIFIED'
  verifiedBy: string | null
  verifiedAt: string | null
  verificationSource: 'MANUAL' | 'DEVELOPMENT_AUTO' | null
  emergencyCategory: string | null
  severity: string | null
  peopleAffected: number | null
  extractedDetails: {
    classificationBasis: string
    assistanceRequired: string
  } | null
}

type ApiError = { error?: string; diagnostic?: string }

async function authorizedRequest<T>(url: string, init?: RequestInit): Promise<T> {
  if (!supabase) throw new Error('The configured sign-in service is unavailable.')
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(`Unable to verify your sign-in: ${error.message}`)
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in with an approved response-personnel account.')

  const headers = new Headers(init?.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init?.body) headers.set('Content-Type', 'application/json')

  const response = await fetch(url, { ...init, headers })
  const contentType = response.headers.get('content-type') ?? 'unknown content type'
  let body: (T & ApiError) | undefined
  try {
    body = await response.json() as T & ApiError
  } catch {
    const responseFormat = contentType.includes('json') ? 'invalid JSON' : `a non-JSON response (${contentType})`
    throw new Error(
      response.ok
        ? `The incident API returned ${responseFormat} (HTTP ${response.status}).`
        : `The incident API request failed (HTTP ${response.status}) with ${responseFormat}. Check that the development API server is running.`,
    )
  }
  if (!response.ok) {
    const message = body?.error || `Request failed (${response.status}).`
    const diagnostic = import.meta.env.DEV && body?.diagnostic ? ` ${body.diagnostic}` : ''
    throw new Error(`${message}${diagnostic}`)
  }
  return body
}

const formatTimestamp = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function DevelopmentSimulation() {
  const [events, setEvents] = useState<IngestedEvent[]>([])
  const [runId, setRunId] = useState<string | null>(null)
  const [nextEventIndex, setNextEventIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [autoVerifying, setAutoVerifying] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadEvents = useCallback(async () => {
    const result = await authorizedRequest<IngestedEvent[]>('/api/incident-events?limit=20')
    setEvents(result)
  }, [])

  useEffect(() => {
    let active = true
    void authorizedRequest<IngestedEvent[]>('/api/incident-events?limit=20')
      .then((result) => {
        if (active) setEvents(result)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load the incident feed.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!runId) return

    const timeoutId = window.setTimeout(() => {
      setLoading(true)
      setError('')
      void authorizedRequest<{ event: IngestedEvent; duplicate: boolean }>('/api/development/simulation/event', {
        method: 'POST',
        body: JSON.stringify({ runId, eventIndex: nextEventIndex }),
      })
        .then(async ({ event }) => {
          setNotice(`${event.sourceType} simulation received at ${formatTimestamp(event.receivedAt)}.`)
          await loadEvents()
          if (nextEventIndex === 2) {
            setRunId(null)
            setNotice('Simulation complete. All three clearly labeled events were submitted.')
          } else {
            setNextEventIndex((index) => index + 1)
          }
        })
        .catch((requestError: unknown) => {
          setError(requestError instanceof Error ? requestError.message : 'Simulation event failed.')
          setRunId(null)
        })
        .finally(() => setLoading(false))
    }, nextEventIndex === 0 ? 0 : 1800)

    return () => window.clearTimeout(timeoutId)
  }, [loadEvents, nextEventIndex, runId])

  const startSimulation = () => {
    if (!globalThis.crypto?.randomUUID) {
      setError('This browser does not support secure simulation run IDs.')
      return
    }
    setError('')
    setNotice('Starting development-only simulation. One event will arrive every 1.8 seconds.')
    setNextEventIndex(0)
    setRunId(globalThis.crypto.randomUUID())
  }

  const stopSimulation = () => {
    setRunId(null)
    setNotice('Simulation stopped. Events already received remain saved.')
  }

  const autoVerifyEvents = async () => {
    setError('')
    setAutoVerifying(true)
    try {
      const result = await authorizedRequest<{ events: IngestedEvent[] }>('/api/development/simulation/verify', {
        method: 'POST',
      })
      const verifiedEvents = new Map(result.events.map((event) => [event.id, event]))
      setEvents((current) => current.map((event) => verifiedEvents.get(event.id) ?? event))
      setNotice(result.events.length
        ? `Server confirmed ${result.events.length} simulated event${result.events.length === 1 ? '' : 's'} automatically verified.`
        : 'No eligible unverified synthetic events were found.')
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to automatically verify simulated events.')
    } finally {
      setAutoVerifying(false)
    }
  }

  if (!import.meta.env.DEV) return null

  return (
    <section className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-sm" aria-labelledby="development-simulation-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-900">
            <Radio className="h-4 w-4" /> Development demonstration only
          </div>
          <h2 id="development-simulation-title" className="mt-2 text-lg font-semibold text-slate-900">Simulated emergency events</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-700">
            Generates clearly labeled synthetic call, SMS, and report data with configurable test coordinates.
            These are never real calls or live reports.
          </p>
        </div>
        {runId ? (
          <button type="button" onClick={stopSimulation} disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60">
            <Square className="h-4 w-4" /> Stop simulation
          </button>
        ) : (
          <button type="button" onClick={startSimulation} className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-800">
            <Play className="h-4 w-4" /> Run three-event simulation
          </button>
        )}
      </div>

      {events.some((event) => event.simulated && event.verificationStatus === 'UNVERIFIED') ? (
        <button
          type="button"
          onClick={() => void autoVerifyEvents()}
          disabled={autoVerifying}
          className="mt-4 rounded-lg border border-amber-400 bg-white px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {autoVerifying ? 'Verifying synthetic events…' : 'Auto-verify simulated events'}
        </button>
      ) : null}

      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-white p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-amber-950">{notice}</p>}

      <div className="mt-4 space-y-3">
        {events.filter((event) => event.simulated).length === 0 ? (
          <p className="rounded-lg bg-white/80 p-3 text-sm text-slate-600">No simulated events have been recorded in this development database.</p>
        ) : events.filter((event) => event.simulated).map((event) => (
          <article key={event.id} className="rounded-lg border border-amber-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">SIMULATED {event.sourceType}</span>
                {event.verificationSource === 'DEVELOPMENT_AUTO' ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">AUTO-VERIFIED TEST</span>
                ) : null}
                <span className="text-sm font-semibold text-slate-900">{event.emergencyCategory ?? 'Analysis pending'} · {event.severity ?? event.processingStatus}</span>
              </div>
              <time className="text-xs text-slate-500">{formatTimestamp(event.receivedAt)}</time>
            </div>
            <p className="mt-2 text-sm font-medium text-slate-700">{event.location}</p>
            <p className="mt-1 text-sm text-slate-700">{event.content}</p>
            <p className="mt-1 text-xs font-semibold text-amber-800">SIMULATED TEST COORDINATES: {event.latitude}, {event.longitude} — NOT A REAL EMERGENCY</p>
            {event.verificationSource === 'DEVELOPMENT_AUTO' && event.verifiedAt ? (
              <p className="mt-1 text-xs font-medium text-emerald-800">Automatically verified by the authorized development simulation at {formatTimestamp(event.verifiedAt)}.</p>
            ) : null}
            <p className="mt-2 text-xs text-slate-600">
              People affected: {event.peopleAffected ?? 'Unknown'} · Assistance: {event.extractedDetails?.assistanceRequired ?? 'Unknown'}
            </p>
            {event.extractedDetails?.classificationBasis && (
              <p className="mt-1 text-xs text-slate-500">{event.extractedDetails.classificationBasis}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
