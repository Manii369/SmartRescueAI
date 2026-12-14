import { useMemo, useState } from 'react'
import { IncidentMap } from '../components/IncidentMap'
import { SeverityBadge } from '../components/SeverityBadge'
import type { DisasterIncident } from '../types'

type Props = {
  incidents: DisasterIncident[]
  hospitals: any[]
  vehicles: any[]
}

export function DisasterMapPage({ incidents, hospitals, vehicles }: Props) {
  const [selectedType, setSelectedType] = useState('All')
  const [selectedSeverity, setSelectedSeverity] = useState('All')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchResult, setSearchResult] = useState<string>('')
  const [mapCenter, setMapCenter] = useState<[number, number]>([14.5966, 79.9705])
  const [selectedIncidentId, setSelectedIncidentId] = useState(incidents[0]?.id ?? '')

  const filteredIncidents = useMemo(() => {
    return incidents.filter((incident) => {
      const matchesType = selectedType === 'All' || incident.type === selectedType
      const matchesSeverity = selectedSeverity === 'All' || incident.severity === selectedSeverity
      const matchesLocation = incident.location.toLowerCase().includes(searchTerm.toLowerCase())
      return matchesType && matchesSeverity && matchesLocation
    })
  }, [incidents, selectedType, selectedSeverity, searchTerm])

  const selectedIncident = filteredIncidents.find((incident) => incident.id === selectedIncidentId) ?? filteredIncidents[0] ?? incidents[0]

  const handleLocationSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const term = searchTerm.trim()
    if (!term) {
      return
    }

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(term)}`)
      const data = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>
      const match = data[0]

      if (!match) {
        setSearchResult('No matching place was found. Try a district, city, village, hospital, or landmark.')
        return
      }

      setMapCenter([Number(match.lat), Number(match.lon)])
      setSearchResult(`Search result: ${match.display_name}`)
    } catch {
      setSearchResult('Map search is temporarily unavailable. You can still navigate the map manually.')
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.7fr_0.9fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Map Controls</div>
            <div className="text-lg font-semibold text-slate-800">Real geographic map</div>
          </div>
          <form onSubmit={handleLocationSearch} className="flex flex-col gap-2 sm:flex-row">
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search district, city, hospital, landmark"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            />
            <button type="submit" className="rounded-xl bg-cyan-600 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-500">
              Search
            </button>
            <select
              value={selectedType}
              onChange={(event) => setSelectedType(event.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              <option value="All">All types</option>
              {Array.from(new Set(incidents.map((incident) => incident.type))).map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <select
              value={selectedSeverity}
              onChange={(event) => setSelectedSeverity(event.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              <option value="All">All severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
            </select>
          </form>
        </div>

        {searchResult ? (
          <div className="mb-3 rounded-xl border border-cyan-100 bg-cyan-50 px-3 py-2 text-sm text-cyan-800">
            {searchResult}
          </div>
        ) : null}

        <IncidentMap
          incidents={filteredIncidents}
          hospitals={hospitals}
          vehicles={vehicles}
          selectedIncidentId={selectedIncidentId}
          onIncidentSelect={setSelectedIncidentId}
          mapCenter={mapCenter}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="text-xs uppercase tracking-[0.24em] text-slate-400">Selected disaster</div>
        {selectedIncident ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xl font-semibold text-slate-800">{selectedIncident.name}</div>
              <SeverityBadge severity={selectedIncident.severity} />
            </div>
            <div className="text-sm text-slate-500">{selectedIncident.location}</div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Details</div>
              <div className="mt-2 text-sm text-slate-600">Type: {selectedIncident.type}</div>
              <div className="text-sm text-slate-600">Affected people: {selectedIncident.affectedPeople}</div>
              <div className="text-sm text-slate-600">Status: {selectedIncident.status}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Assigned resources</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {selectedIncident.assignedResources.map((resource) => (
                  <span key={resource} className="rounded-full bg-cyan-100 px-2 py-1 text-xs font-medium text-cyan-700">{resource}</span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-8 text-sm text-slate-500">There are no simulated incidents matching the current filters.</div>
        )}
      </div>
    </div>
  )
}
