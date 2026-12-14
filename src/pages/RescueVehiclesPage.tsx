import { useMemo, useState } from 'react'
import { AlertTriangle, Route } from 'lucide-react'
import type { RescueVehicle, RouteStatus } from '../types'

const demoPasskey = import.meta.env.VITE_DEMO_PASSKEY ?? 'demo-passkey-2026'

type Props = {
  vehicles: RescueVehicle[]
  onStartJourney: (vehicleId: string, destination: string, routeStatus: RouteStatus) => void
}

export function RescueVehiclesPage({ vehicles, onStartJourney }: Props) {
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id ?? '')
  const [searchTerm, setSearchTerm] = useState('')

  const visibleVehicles = useMemo(() => {
    return vehicles.filter((vehicle) => {
      const query = searchTerm.toLowerCase()
      return (
        vehicle.id.toLowerCase().includes(query) ||
        vehicle.type.toLowerCase().includes(query) ||
        vehicle.location.toLowerCase().includes(query)
      )
    })
  }, [vehicles, searchTerm])

  const selectedVehicle = visibleVehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? vehicles[0]

  const startJourney = () => {
    const passkey = window.prompt('Enter the demonstration passkey to authorize the route dispatch.')
    if (passkey !== demoPasskey) {
      window.alert('Passkey rejected. Use the configured demo credential for this prototype.')
      return
    }

    const destination = selectedVehicle?.assignedIncident ? 'Riverside District' : 'Central Depot'
    const routeStatus: RouteStatus = ['Clear', 'Blocked', 'Unknown'][Math.floor(Math.random() * 3)] as RouteStatus
    onStartJourney(selectedVehicle.id, destination, routeStatus)
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="text-lg font-semibold text-slate-800">Vehicle fleet overview</div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
            <Route className="h-4 w-4" />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search vehicles"
              className="w-full bg-transparent outline-none placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {visibleVehicles.map((vehicle) => (
            <button
              key={vehicle.id}
              type="button"
              onClick={() => setSelectedVehicleId(vehicle.id)}
              className={`rounded-2xl border p-4 text-left transition ${selectedVehicle?.id === vehicle.id ? 'border-cyan-200 bg-cyan-50' : 'border-slate-200 bg-slate-50 hover:border-slate-300'}`}
            >
              <div className="flex items-center justify-between">
                <div className="font-semibold text-slate-800">{vehicle.id}</div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-medium ${vehicle.status === 'Available' ? 'bg-emerald-100 text-emerald-700' : vehicle.status === 'On Duty' ? 'bg-cyan-100 text-cyan-700' : 'bg-red-100 text-red-700'}`}>
                  {vehicle.status}
                </span>
              </div>
              <div className="mt-3 text-sm text-slate-500">{vehicle.type}</div>
              <div className="mt-1 text-sm text-slate-500">{vehicle.team}</div>
              <div className="mt-3 text-xs text-slate-500">{vehicle.location}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 text-lg font-semibold text-slate-800">Fleet table</div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Vehicle ID</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">ETA</th>
                </tr>
              </thead>
              <tbody>
                {visibleVehicles.map((vehicle) => (
                  <tr key={vehicle.id} className="border-t border-slate-200">
                    <td className="px-3 py-2 font-medium text-slate-700">{vehicle.id}</td>
                    <td className="px-3 py-2">{vehicle.type}</td>
                    <td className="px-3 py-2">{vehicle.team}</td>
                    <td className="px-3 py-2">{vehicle.status}</td>
                    <td className="px-3 py-2">{vehicle.estimatedArrival}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-lg font-semibold text-slate-800">Vehicle detail</div>
            {selectedVehicle ? (
              <button type="button" onClick={startJourney} className="rounded-xl bg-[#102B4E] px-3 py-2 text-xs font-medium text-white hover:bg-[#0A1D35]">
                Start Journey
              </button>
            ) : null}
          </div>

          {selectedVehicle ? (
            <div className="space-y-3 text-sm text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Unit</div>
                <div className="mt-2 text-lg font-semibold text-slate-800">{selectedVehicle.id}</div>
                <div>{selectedVehicle.type} · {selectedVehicle.team}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Status</div>
                  <div className="mt-2 text-base font-semibold text-slate-800">{selectedVehicle.status}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">ETA</div>
                  <div className="mt-2 text-base font-semibold text-slate-800">{selectedVehicle.estimatedArrival}</div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Current location</div>
                <div className="mt-2 font-medium text-slate-700">{selectedVehicle.location}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-400">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Route status
                </div>
                <div className="mt-2 text-base font-semibold text-slate-800">{selectedVehicle.routeStatus ?? 'Unknown'}</div>
                <div className="mt-1 text-xs text-slate-500">Simulated route and road-condition data only.</div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">No vehicle selected.</div>
          )}
        </div>
      </div>
    </div>
  )
}
