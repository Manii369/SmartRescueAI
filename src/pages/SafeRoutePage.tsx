import { Compass, MapPinned, Route, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'

const routeOptions = [
  {
    id: 'A',
    label: 'Primary route',
    distance: '4.8 km',
    time: '12 min',
    status: 'No known hazards reported',
    tone: 'good',
    warning: 'Road network is clear with a verified checkpoint ahead.',
  },
  {
    id: 'B',
    label: 'Alternative route',
    distance: '5.6 km',
    time: '15 min',
    status: 'Hazard reported — review alternative routes',
    tone: 'warning',
    warning: 'Flooding reported near Bridge Street; verify before final dispatch.',
  },
  {
    id: 'C',
    label: 'Low-traffic option',
    distance: '6.9 km',
    time: '18 min',
    status: 'Data outdated',
    tone: 'neutral',
    warning: 'Hazard data last refreshed 43 minutes ago. Confirm route status before travel.',
  },
]

export function SafeRoutePage() {
  const [source, setSource] = useState('North Sector Shelter')
  const [destination, setDestination] = useState('Harbor Heights Clinic')
  const [mode, setMode] = useState('Car')

  const selectedRoute = useMemo(() => routeOptions[0], [])

  return (
    <div className="space-y-6">
      <div className="app-panel rounded-2xl p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="eyebrow">Public access route planner</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Safe route finder</h2>
          </div>
          <div className="data-pill border border-emerald-200 bg-emerald-50 text-emerald-700">
            <span className="status-dot bg-emerald-500" />
            Route data refreshed 3 min ago
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Route className="h-5 w-5 text-cyan-600" />
            Route details
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm text-slate-600">
              Source location
              <input
                value={source}
                onChange={(event) => setSource(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-700 outline-none ring-0 transition focus:border-cyan-300"
              />
            </label>

            <label className="block text-sm text-slate-600">
              Destination
              <input
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-700 outline-none ring-0 transition focus:border-cyan-300"
              />
            </label>

            <label className="block text-sm text-slate-600 md:col-span-2">
              Travel mode
              <select
                value={mode}
                onChange={(event) => setMode(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-700 outline-none ring-0 transition focus:border-cyan-300"
              >
                <option value="Car">Car</option>
                <option value="Ambulance">Ambulance</option>
                <option value="Walking">Walking</option>
                <option value="Bike">Bike</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0d1f34] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0b1728]"
          >
            <Compass className="h-4 w-4" />
            Calculate safe route
          </button>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-lg font-semibold text-slate-900">Route status</div>
            <span className="data-pill border border-emerald-200 bg-emerald-50 text-emerald-700">
              <span className="status-dot bg-emerald-500" />
              Live
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              {selectedRoute.status}
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Distance</div>
                <div className="mt-2 text-xl font-semibold text-slate-900">{selectedRoute.distance}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Travel time</div>
                <div className="mt-2 text-xl font-semibold text-slate-900">{selectedRoute.time}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Mode</div>
                <div className="mt-2 text-xl font-semibold text-slate-900">{mode}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {routeOptions.map((route) => (
          <div
            key={route.id}
            className={`rounded-2xl border p-4 ${
              route.id === selectedRoute.id
                ? 'border-cyan-200 bg-cyan-50 shadow-sm shadow-cyan-100'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="text-base font-semibold text-slate-900">{route.label}</div>
              {route.tone === 'good' ? (
                <span className="data-pill border border-emerald-200 bg-emerald-50 text-emerald-700">safe</span>
              ) : route.tone === 'warning' ? (
                <span className="data-pill border border-amber-200 bg-amber-50 text-amber-700">review</span>
              ) : (
                <span className="data-pill border border-slate-200 bg-slate-100 text-slate-700">status unknown</span>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <span>{route.distance}</span>
              <span>{route.time}</span>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              {route.tone === 'good' ? (
                <ShieldCheck className="mt-0.5 h-4 w-4 text-emerald-600" />
              ) : route.tone === 'warning' ? (
                <TriangleAlert className="mt-0.5 h-4 w-4 text-amber-600" />
              ) : (
                <MapPinned className="mt-0.5 h-4 w-4 text-slate-500" />
              )}
              <span>{route.warning}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="app-panel rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
          <MapPinned className="h-5 w-5 text-cyan-600" />
          Route overview
        </div>
        <div className="relative h-56 overflow-hidden rounded-2xl border border-slate-200 bg-[radial-gradient(circle_at_center,_rgba(39,100,184,0.10),_transparent_60%),linear-gradient(135deg,#edf4fa_0%,#dfeaf4_100%)]">
          <div className="absolute left-[14%] top-[24%] h-24 w-24 rounded-full border border-cyan-300/60 bg-cyan-100/40" />
          <div className="absolute right-[20%] top-[18%] h-20 w-20 rounded-full border border-amber-300/60 bg-amber-100/50" />
          <div className="absolute left-[28%] top-[52%] h-40 w-[56%] rounded-[999px] border-[3px] border-dashed border-slate-400/80" />
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-slate-400/60" />
          <div className="absolute left-[24%] top-[44%] h-4 w-4 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/40" />
          <div className="absolute right-[24%] top-[42%] h-4 w-4 rounded-full bg-red-500 shadow-lg shadow-red-500/40" />
        </div>
      </div>
    </div>
  )
}
