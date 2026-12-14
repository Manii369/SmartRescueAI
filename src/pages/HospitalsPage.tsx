import { useMemo, useState } from 'react'
import { Building2, Filter } from 'lucide-react'
import { IncidentMap } from '../components/IncidentMap'
import { sortHospitalsByCapacity } from '../services/appData'
import type { Hospital } from '../types'

type Props = {
  hospitals: Hospital[]
  incidents: any[]
  vehicles: any[]
  onAllocate: (hospitalId: string, count: number) => void
}

export function HospitalsPage({ hospitals, incidents, vehicles, onAllocate }: Props) {
  const [cityFilter, setCityFilter] = useState('All')
  const [capacityFilter, setCapacityFilter] = useState('All')
  const [selectedHospitalId, setSelectedHospitalId] = useState(hospitals[0]?.id ?? '')
  const [allocationCount, setAllocationCount] = useState(5)
  const [allocationError, setAllocationError] = useState('')

  const visibleHospitals = useMemo(() => {
    return sortHospitalsByCapacity(hospitals).filter((hospital) => {
      const cityMatch = cityFilter === 'All' || hospital.city === cityFilter
      const capacityMatch =
        capacityFilter === 'All' ||
        (capacityFilter === 'High' && hospital.availableCapacity > 60) ||
        (capacityFilter === 'Medium' && hospital.availableCapacity > 30 && hospital.availableCapacity <= 60) ||
        (capacityFilter === 'Low' && hospital.availableCapacity <= 30)
      return cityMatch && capacityMatch
    })
  }, [hospitals, cityFilter, capacityFilter])

  const selectedHospital = visibleHospitals.find((hospital) => hospital.id === selectedHospitalId) ?? hospitals[0]

  const handleAllocate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedHospital) return

    const count = Number(allocationCount)
    if (count <= 0) {
      setAllocationError('Allocation must be greater than zero.')
      return
    }

    if (count > selectedHospital.availableCapacity) {
      setAllocationError(`Allocation exceeds available capacity of ${selectedHospital.availableCapacity}.`)
      return
    }

    setAllocationError('')
    onAllocate(selectedHospital.id, count)
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="text-lg font-semibold text-slate-800">Hospital capacity network</div>
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              <Filter className="h-4 w-4" />
              <select value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} className="bg-transparent outline-none">
                <option value="All">All cities</option>
                {[...new Set(hospitals.map((hospital) => hospital.city))].map((city) => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </select>
            </div>
            <select value={capacityFilter} onChange={(event) => setCapacityFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 outline-none">
              <option value="All">All capacity</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        <IncidentMap incidents={incidents} hospitals={visibleHospitals} vehicles={vehicles} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 text-lg font-semibold text-slate-800">Hospital directory</div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Hospital</th>
                  <th className="px-3 py-2">City</th>
                  <th className="px-3 py-2">Available</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleHospitals.map((hospital) => (
                  <tr key={hospital.id} className="border-t border-slate-200">
                    <td className="px-3 py-2">
                      <button type="button" onClick={() => setSelectedHospitalId(hospital.id)} className="font-medium text-slate-700 hover:text-cyan-700">
                        {hospital.name}
                      </button>
                    </td>
                    <td className="px-3 py-2">{hospital.city}</td>
                    <td className="px-3 py-2">{hospital.availableCapacity}</td>
                    <td className="px-3 py-2">{hospital.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-800">
            <Building2 className="h-5 w-5 text-cyan-600" />
            Hospital detail
          </div>
          {selectedHospital ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-lg font-semibold text-slate-800">{selectedHospital.name}</div>
                <div className="mt-1 text-sm text-slate-500">{selectedHospital.city}</div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Total</div>
                  <div className="mt-1 text-lg font-semibold text-slate-800">{selectedHospital.totalCapacity}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Occupied</div>
                  <div className="mt-1 text-lg font-semibold text-slate-800">{selectedHospital.currentOccupancy}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Available</div>
                  <div className="mt-1 text-lg font-semibold text-slate-800">{selectedHospital.availableCapacity}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Allocated</div>
                  <div className="mt-1 text-lg font-semibold text-slate-800">{selectedHospital.injuredAllocated}</div>
                </div>
              </div>

              <form onSubmit={handleAllocate} className="space-y-3">
                <label className="block text-sm text-slate-600">
                  People to allocate
                  <input
                    type="number"
                    value={allocationCount}
                    onChange={(event) => setAllocationCount(Number(event.target.value))}
                    min="1"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
                  />
                </label>
                {allocationError ? <div className="text-sm text-red-600">{allocationError}</div> : null}
                <button type="submit" className="w-full rounded-xl bg-[#102B4E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A1D35]">
                  Allocate injured people
                </button>
              </form>
            </div>
          ) : (
            <div className="text-sm text-slate-500">No hospital selected.</div>
          )}
        </div>
      </div>
    </div>
  )
}
