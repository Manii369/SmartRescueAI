import { useCallback, useEffect, useState } from 'react'
import { authorizedRescueRequest } from '../services/rescueAssignments'
import type { SafeLocation } from '../types'

type FormValues = {
  name: string
  type: SafeLocation['type']
  address: string
  description: string
  services: string
  capacity: string
  operationalStatus: SafeLocation['operationalStatus']
  latitude: string
  longitude: string
}

const emptyForm: FormValues = {
  name: '',
  type: 'SHELTER',
  address: '',
  description: '',
  services: '',
  capacity: '',
  operationalStatus: 'UNKNOWN',
  latitude: '',
  longitude: '',
}

const toForm = (location: SafeLocation): FormValues => ({
  name: location.name,
  type: location.type,
  address: location.address,
  description: location.description,
  services: location.services.join(', '),
  capacity: location.capacity === null ? '' : String(location.capacity),
  operationalStatus: location.operationalStatus,
  latitude: String(location.latitude),
  longitude: String(location.longitude),
})

export function SafeLocationManagementPage() {
  const [locations, setLocations] = useState<SafeLocation[]>([])
  const [form, setForm] = useState<FormValues>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setLocations(await authorizedRescueRequest<SafeLocation[]>('/api/authority/safe-locations'))
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load safe locations.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const change = (field: keyof FormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    const payload = {
      name: form.name,
      type: form.type,
      address: form.address,
      description: form.description,
      services: form.services.split(',').map((service) => service.trim()).filter(Boolean),
      capacity: form.capacity.trim() ? Number(form.capacity) : null,
      operationalStatus: form.operationalStatus,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
    }
    try {
      const location = await authorizedRescueRequest<SafeLocation>(
        editingId ? `/api/authority/safe-locations/${encodeURIComponent(editingId)}` : '/api/authority/safe-locations',
        { method: editingId ? 'PATCH' : 'POST', body: JSON.stringify(payload) },
      )
      setLocations((current) => editingId
        ? current.map((item) => item.id === location.id ? location : item)
        : [location, ...current])
      setNotice(editingId
        ? 'Changes saved. The location is unverified until an authority verifies it again.'
        : 'Location saved as unverified. Verify it before it can appear on the public map.')
      setForm(emptyForm)
      setEditingId(null)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The location could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const verify = async (location: SafeLocation) => {
    setError('')
    setNotice('')
    try {
      const updated = await authorizedRescueRequest<SafeLocation>(
        `/api/authority/safe-locations/${encodeURIComponent(location.id)}/verify`,
        { method: 'POST' },
      )
      setLocations((current) => current.map((item) => item.id === updated.id ? updated : item))
      setNotice(`${updated.name} verification was persisted. It is now eligible for the public map if active and current.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The location could not be verified.')
    }
  }

  const deactivate = async (location: SafeLocation) => {
    setError('')
    setNotice('')
    try {
      const updated = await authorizedRescueRequest<SafeLocation>(
        `/api/authority/safe-locations/${encodeURIComponent(location.id)}/deactivate`,
        { method: 'POST' },
      )
      setLocations((current) => current.map((item) => item.id === updated.id ? updated : item))
      setNotice(`${updated.name} was deactivated.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The location could not be deactivated.')
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="app-panel rounded-2xl p-5">
          <h1 className="text-2xl font-semibold text-slate-900">Manage Safe Places</h1>
          <p className="mt-1 text-sm text-slate-600">Authority-managed records are not public until verified. Any edit resets verification; verify only after confirming the stored details and coordinates.</p>
        </header>
        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        {notice ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p> : null}

        <form onSubmit={submit} className="app-panel grid gap-4 rounded-2xl p-5 md:grid-cols-2">
          <h2 className="text-lg font-semibold text-slate-900 md:col-span-2">{editingId ? 'Edit location' : 'Add a safe location'}</h2>
          <label className="text-sm font-medium text-slate-700">Name
            <input required maxLength={160} value={form.name} onChange={(event) => change('name', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Type
            <select value={form.type} onChange={(event) => change('type', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
              <option value="SHELTER">Shelter</option><option value="HOSPITAL">Hospital</option><option value="ASSEMBLY_POINT">Assembly point</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Address
            <input maxLength={300} value={form.address} onChange={(event) => change('address', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Operational status
            <select value={form.operationalStatus} onChange={(event) => change('operationalStatus', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
              {(['OPEN', 'LIMITED', 'FULL', 'CLOSED', 'UNKNOWN'] as const).map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">Description
            <textarea rows={2} maxLength={1000} value={form.description} onChange={(event) => change('description', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Services (comma separated)
            <input value={form.services} onChange={(event) => change('services', event.target.value)} placeholder="Water, first aid" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Capacity
            <input type="number" min="0" max="1000000" value={form.capacity} onChange={(event) => change('capacity', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Latitude
            <input required type="number" step="any" min="-90" max="90" value={form.latitude} onChange={(event) => change('latitude', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Longitude
            <input required type="number" step="any" min="-180" max="180" value={form.longitude} onChange={(event) => change('longitude', event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
          </label>
          <div className="flex gap-2 md:col-span-2">
            <button disabled={saving} type="submit" className="rounded-lg bg-[#102B4E] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create unverified location'}</button>
            {editingId ? <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm) }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel edit</button> : null}
          </div>
        </form>

        <section className="app-panel space-y-3 rounded-2xl p-5">
          <h2 className="text-lg font-semibold text-slate-900">Stored safe locations</h2>
          {loading ? <p className="text-sm text-slate-500">Loading…</p> : null}
          {!loading && locations.length === 0 ? <p className="text-sm text-slate-600">No safe-location records are stored.</p> : null}
          {locations.map((location) => (
            <article key={location.id} className={`rounded-xl border p-4 ${location.isActive ? 'border-slate-200' : 'border-slate-300 bg-slate-50 opacity-75'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-900">{location.name}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    <span>{location.type.replaceAll('_', ' ')}</span>
                    <span>· {location.operationalStatus}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${location.verificationStatus === 'VERIFIED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                      {location.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED — NOT PUBLIC'}
                    </span>
                    <span>· {location.isActive ? 'Active' : 'Inactive'}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{location.latitude}, {location.longitude} · Updated {new Date(location.lastUpdatedAt).toLocaleString()}{location.isStale ? ' · STALE' : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setEditingId(location.id); setForm(toForm(location)); setNotice(''); setError('') }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700">Edit</button>
                  {location.isActive && location.verificationStatus !== 'VERIFIED' ? <button type="button" onClick={() => void verify(location)} className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-900">Verify</button> : null}
                  {location.isActive ? <button type="button" onClick={() => void deactivate(location)} className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-800">Deactivate</button> : null}
                </div>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  )
}
