import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LocateFixed, MapPinned, ShieldCheck } from 'lucide-react'
import { SafePlacesMap } from '../components/SafePlacesMap'
import type { SafeLocation } from '../types'

type Props = { canManage?: boolean }
type StartingPoint = { position: [number, number]; label: string }

const validCoordinate = (value: number, minimum: number, maximum: number) => (
  Number.isFinite(value) && value >= minimum && value <= maximum
)

export function PublicSafePlacesPage({ canManage = false }: Props) {
  const [locations, setLocations] = useState<SafeLocation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [startingPoint, setStartingPoint] = useState<StartingPoint | null>(null)
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [startError, setStartError] = useState('')

  useEffect(() => {
    let active = true
    void fetch('/api/public/safe-locations')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Safe-place data is unavailable (${response.status}).`)
        return await response.json() as SafeLocation[]
      })
      .then((data) => {
        if (active) setLocations(data)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Safe-place data is unavailable.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const eligibleLocations = useMemo(() => locations.filter((location) => (
    location.isActive
    && location.verificationStatus === 'VERIFIED'
    && validCoordinate(location.latitude, -90, 90)
    && validCoordinate(location.longitude, -180, 180)
    && !(location.latitude === 0 && location.longitude === 0)
  )), [locations])

  const setStartingCoordinates = (lat: number, lng: number, label: string) => {
    if (!validCoordinate(lat, -90, 90) || !validCoordinate(lng, -180, 180) || (lat === 0 && lng === 0)) {
      setStartError('Enter a valid, non-placeholder latitude and longitude.')
      return
    }
    const position: [number, number] = [lat, lng]
    setStartingPoint({ position, label })
    setStartError('')
  }

  const useBrowserLocation = () => {
    if (!navigator.geolocation) {
      setStartError('Browser location is unavailable. Enter coordinates manually.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setStartingCoordinates(coords.latitude, coords.longitude, 'Your current location (browser provided)'),
      () => setStartError('Location permission was denied or unavailable. Enter coordinates manually.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  const useManualLocation = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (!latitude.trim() || !longitude.trim()) {
      setStartError('Enter both latitude and longitude.')
      return
    }
    setStartingCoordinates(lat, lng, 'Manually entered starting location')
  }
  const mapCenter: [number, number] = startingPoint?.position
    ?? (eligibleLocations[0] ? [eligibleLocations[0].latitude, eligibleLocations[0].longitude] : [0, 0])

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <header className="app-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-800">
              <MapPinned className="h-4 w-4" /> Public directory
            </div>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">Find Safe Places</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">Shows only active authority-verified locations with valid stored coordinates. Confirm current availability with local authorities before travelling.</p>
          </div>
          {canManage ? (
            <Link to="/admin/safe-locations" className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-sm font-semibold text-cyan-900 hover:bg-cyan-100">
              Manage Safe Places
            </Link>
          ) : null}
        </header>

        <section className="app-panel space-y-4 rounded-2xl p-4 sm:p-5" aria-label="Safe location map">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Authority-verified locations</h2>
            <button
              type="button"
              onClick={useBrowserLocation}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LocateFixed className="h-4 w-4" /> Use my location
            </button>
          </div>
          <form onSubmit={useManualLocation} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <label className="text-xs font-semibold text-slate-600">
              Starting latitude
              <input value={latitude} onChange={(event) => setLatitude(event.target.value)} inputMode="decimal" placeholder="e.g. 14.45" className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Starting longitude
              <input value={longitude} onChange={(event) => setLongitude(event.target.value)} inputMode="decimal" placeholder="e.g. 79.98" className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
            </label>
            <button type="submit" className="self-end rounded-lg bg-[#102B4E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A1D35]">Use coordinates</button>
          </form>
          {startError ? <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{startError}</p> : null}
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <ShieldCheck className="mr-1 inline h-4 w-4" /> Route guidance is unavailable. This page does not provide distances, travel times, traffic, road closures, or safe routes.
          </div>
          {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
          <SafePlacesMap
            locations={eligibleLocations}
            center={mapCenter}
            startingPoint={startingPoint}
            hasReferencePoint={Boolean(startingPoint || eligibleLocations.length)}
          />
          {loading ? <p className="text-sm text-slate-500">Loading verified public locations…</p> : null}
          {!loading && !error && eligibleLocations.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              No active, coordinate-valid authority-verified safe locations are currently published. Unverified, inactive, and invalidly located entries are not shown as safe destinations.
            </p>
          ) : null}
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Safe place details">
          {eligibleLocations.map((location) => (
            <article key={location.id} className={`app-panel rounded-2xl p-4 ${location.isStale ? 'border border-amber-300' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-900">{location.name}</h3>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{location.type.replaceAll('_', ' ')}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${location.confirmedSafeDestination ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                  {location.confirmedSafeDestination ? 'Verified · operational' : 'Availability not confirmed'}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-700">{location.address || location.description || 'Address or description not provided.'}</p>
              {location.description && location.address ? <p className="mt-1 text-sm text-slate-600">{location.description}</p> : null}
              <p className="mt-2 text-sm text-slate-600">Services: {location.services.length ? location.services.join(', ') : 'Not specified'}</p>
              <p className="mt-1 text-sm text-slate-600">Capacity: {location.capacity ?? 'Not specified'} · Status: {location.operationalStatus}</p>
              <p className="mt-1 text-xs text-slate-500">Last updated: {new Date(location.lastUpdatedAt).toLocaleString()}</p>
              {location.isStale ? <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-900">Information may be stale. Confirm directly before relying on this location.</p> : null}
            </article>
          ))}
        </section>
        <footer className="text-center text-xs text-slate-500">A location is not an emergency dispatch service. In immediate danger, contact local emergency services.</footer>
      </div>
    </main>
  )
}
