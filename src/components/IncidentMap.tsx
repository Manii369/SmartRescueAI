import { useEffect, useState } from 'react'
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip } from 'react-leaflet'
import L from 'leaflet'
import type { DisasterIncident, Hospital, RescueVehicle } from '../types'

const markerColors: Record<string, string> = {
  Critical: '#F04452',
  High: '#F97316',
  Moderate: '#25C8DF',
  Low: '#2563eb',
}

const incidentIcon = (color: string, active = false) =>
  new L.DivIcon({
    className: '',
    html: `<span style="background:${color};width:${active ? 22 : 18}px;height:${active ? 22 : 18}px;border-radius:50%;display:block;border:2px solid white;box-shadow:0 2px 10px rgba(0,0,0,.2);"></span>`,
    iconSize: [active ? 22 : 18, active ? 22 : 18],
    iconAnchor: [active ? 11 : 9, active ? 11 : 9],
  })

const hospitalIcon = new L.DivIcon({
  className: '',
  html: '<span style="background:#0A1D35;width:16px;height:16px;border-radius:50%;display:block;border:2px solid white;box-shadow:0 2px 10px rgba(0,0,0,.2);"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
})

const vehicleIcon = new L.DivIcon({
  className: '',
  html: '<span style="background:#34d399;width:14px;height:14px;border-radius:50%;display:block;border:2px solid white;box-shadow:0 2px 10px rgba(0,0,0,.2);"></span>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
})

const userLocationIcon = new L.DivIcon({
  className: '',
  html: '<span style="background:#22c55e;width:18px;height:18px;border-radius:50%;display:block;border:3px solid white;box-shadow:0 0 0 6px rgba(34,197,94,0.22),0 0 18px rgba(34,197,94,0.7);"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
})

type Props = {
  incidents: DisasterIncident[]
  incidentEvents?: IncidentEventMarker[]
  hospitals?: Hospital[]
  vehicles?: RescueVehicle[]
  selectedIncidentId?: string
  onIncidentSelect?: (incidentId: string) => void
  mapCenter?: [number, number]
}

export type IncidentEventMarker = {
  id: string
  sourceType: string
  simulated: boolean
  content: string
  location: string
  latitude: number
  longitude: number
  receivedAt: string
  emergencyCategory: string | null
  severity: string | null
  peopleAffected: number | null
  extractedDetails: {
    classificationBasis: string
  } | null
}

export function IncidentMap({ incidents, incidentEvents = [], hospitals = [], vehicles = [], selectedIncidentId, onIncidentSelect, mapCenter }: Props) {
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserPosition([position.coords.latitude, position.coords.longitude])
        setAccuracy(position.coords.accuracy)
      },
      () => {
        setUserPosition(null)
        setAccuracy(null)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  }, [])

  const defaultCenter: [number, number] = mapCenter ?? userPosition ?? [14.5966, 79.9705]

  return (
    <div className="h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <MapContainer center={defaultCenter} zoom={12} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {userPosition ? (
          <>
            <Marker position={userPosition} icon={userLocationIcon}>
              <Popup>
                <div className="space-y-1 text-sm text-slate-700">
                  <div className="text-base font-semibold text-slate-800">Your current location</div>
                  <div>Latitude: {userPosition[0].toFixed(5)}</div>
                  <div>Longitude: {userPosition[1].toFixed(5)}</div>
                  {accuracy !== null ? <div>Accuracy: {Math.round(accuracy)}m</div> : null}
                </div>
              </Popup>
              <Tooltip direction="top" offset={[0, -10]} opacity={1}>
                You are here
              </Tooltip>
            </Marker>
            {accuracy !== null ? (
              <Circle center={userPosition} radius={accuracy} pathOptions={{ color: '#22c55e', fillOpacity: 0.12 }} />
            ) : null}
          </>
        ) : null}

        {incidents.map((incident) => (
          <Marker
            key={incident.id}
            position={[incident.coordinates.lat, incident.coordinates.lng]}
            icon={incidentIcon(markerColors[incident.severity] ?? '#25C8DF', incident.id === selectedIncidentId)}
            eventHandlers={{
              click: () => {
                if (onIncidentSelect) {
                  onIncidentSelect(incident.id)
                }
              },
            }}
          >
            <Popup>
              <div className="space-y-1 text-sm text-slate-700">
                <div className="text-base font-semibold text-slate-800">{incident.name}</div>
                <div>{incident.location}</div>
                <div>Severity: {incident.severity}</div>
                <div>Affected: {incident.affectedPeople}</div>
                <div>Resources: {incident.assignedResources.join(', ') || 'Pending assignment'}</div>
              </div>
            </Popup>
            <Tooltip direction="top" offset={[0, -10]} opacity={1}>
              {incident.name}
            </Tooltip>
          </Marker>
        ))}

        {incidentEvents.map((event) => (
          <CircleMarker
            key={`reported-${event.id}`}
            center={[event.latitude, event.longitude]}
            radius={8}
            pathOptions={{
              color: markerColors[event.severity ?? ''] ?? '#7c3aed',
              fillColor: markerColors[event.severity ?? ''] ?? '#7c3aed',
              fillOpacity: 0.85,
              weight: 2,
            }}
          >
            <Popup>
              <div className="space-y-1 text-sm text-slate-700">
                <div className="text-base font-semibold text-slate-800">{event.emergencyCategory ?? 'Unclassified'} · {event.sourceType}</div>
                {event.simulated ? <div className="font-semibold text-amber-800">SIMULATED TEST DATA — NOT A REAL EMERGENCY</div> : null}
                <div>{event.location}</div>
                <div>Severity: {event.severity ?? 'Unknown'}</div>
                <div>Affected: {event.peopleAffected ?? 'Unknown'}</div>
                <div>{new Date(event.receivedAt).toLocaleString()}</div>
                <p>{event.content}</p>
                {event.extractedDetails?.classificationBasis
                  ? <div className="text-xs text-slate-500">{event.extractedDetails.classificationBasis}</div>
                  : null}
              </div>
            </Popup>
            <Tooltip direction="top" opacity={1}>
              {event.emergencyCategory ?? 'Unclassified'} · {event.severity ?? 'Unknown'}
            </Tooltip>
          </CircleMarker>
        ))}

        {hospitals.map((hospital) => (
          <Marker key={hospital.id} position={[hospital.coordinates.lat, hospital.coordinates.lng]} icon={hospitalIcon}>
            <Popup>
              <div className="space-y-1 text-sm text-slate-700">
                <div className="text-base font-semibold text-slate-800">{hospital.name}</div>
                <div>{hospital.city}</div>
                <div>Capacity: {hospital.availableCapacity} available</div>
              </div>
            </Popup>
          </Marker>
        ))}

        {vehicles.map((vehicle) => (
          <Marker key={vehicle.id} position={[vehicle.coordinates.lat, vehicle.coordinates.lng]} icon={vehicleIcon}>
            <Popup>
              <div className="space-y-1 text-sm text-slate-700">
                <div className="text-base font-semibold text-slate-800">{vehicle.id}</div>
                <div>{vehicle.type}</div>
                <div>Status: {vehicle.status}</div>
                <div>ETA: {vehicle.estimatedArrival}</div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
