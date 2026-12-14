import { supabase } from '../lib/supabase'
import type { RescueAssignment, RescueDriver } from '../types'

export type DriverAssignment = RescueAssignment & {
  incident: {
    id: string
    name: string
    type: string
    severity: string
    location: string
    coordinates: { lat?: number; lng?: number }
    affectedPeople: number
  }
  vehicle: {
    id: string
    type: string
    team: string
    destination: string | null
    journeyStatus: string | null
  }
  routeGuidance: {
    status: 'UNAVAILABLE'
    message: string
  }
}

export async function authorizedRescueRequest<T>(url: string, init?: RequestInit): Promise<T> {
  if (!supabase) throw new Error('The configured sign-in service is unavailable.')
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(`Unable to verify your sign-in: ${error.message}`)
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in with an approved response-personnel account.')
  const headers = new Headers(init?.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init?.body) headers.set('Content-Type', 'application/json')
  const response = await fetch(url, { ...init, headers })
  const body = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`)
  return body
}

export async function streamRescueAssignments(
  signal: AbortSignal,
  onSnapshot: (assignments: RescueAssignment[]) => void,
  onAssignment: (assignment: RescueAssignment) => void,
) {
  if (!supabase) throw new Error('The configured sign-in service is unavailable.')
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(`Unable to verify your sign-in: ${error.message}`)
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in with an approved response-personnel account.')
  const response = await fetch('/api/assignments/stream', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
    signal,
  })
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(body.error || `Assignment updates are unavailable (${response.status}).`)
  }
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
        let eventName = 'assignment'
        const dataLines: string[] = []
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim()
          if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
        }
        if (!dataLines.length) continue
        const data = JSON.parse(dataLines.join('\n'))
        if (eventName === 'snapshot') onSnapshot(data as RescueAssignment[])
        if (eventName === 'assignment') onAssignment(data as RescueAssignment)
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export type { RescueAssignment, RescueDriver }
