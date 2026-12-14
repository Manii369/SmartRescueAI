import { useMemo } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, Tooltip } from 'react-leaflet'
import type { SafeLocation } from '../types'

type Props = {
  locations: SafeLocation[]
  center: [number, number]
  startingPoint: { position: [number, number]; label: string } | null
  hasReferencePoint: boolean
}

const validCoordinates = (latitude: number, longitude: number) => (
  Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
  && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
  && !(latitude === 0 && longitude === 0)
)

const markerFor = (location: SafeLocation) => {
  const color = location.confirmedSafeDestination ? '#059669' : '#d97706'
  const shape = location.type === 'ASSEMBLY_POINT' ? '4px' : '50%'
  return new L.DivIcon({
    className: '',
    html: `<span style="background:${color};width:20px;height:20px;border-radius:${shape};display:block;border:3px solid white;box-shadow:0 2px 10px rgba(0,0,0,.28)"></span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  })
}

const startIcon = new L.DivIcon({
  className: '',
  html: '<span style="background:#2563eb;width:18px;height:18px;border-radius:50%;display:block;border:3px solid white;box-shadow:0 0 0 6px rgba(37,99,235,.2)"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
})

export function SafePlacesMap({ locations, center, startingPoint, hasReferencePoint }: Props) {
  const visibleLocations = useMemo(() => locations.filter((location) => (
    validCoordinates(location.latitude, location.longitude)
  )), [locations])

  return (
    <div className="h-[430px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <MapContainer key={`${center[0]}:${center[1]}`} center={center} zoom={hasReferencePoint ? 12 : 2} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {visibleLocations.map((location) => (
          <Marker
            key={location.id}
            position={[location.latitude, location.longitude]}
            icon={markerFor(location)}
          >
            <Popup>
              <div className="space-y-1 text-sm text-slate-700">
                <div className="font-semibold text-slate-900">{location.name}</div>
                <div>{location.type.replaceAll('_', ' ')}</div>
                <div>{location.address || location.description || 'No address or description provided.'}</div>
                <div>Status: {location.operationalStatus}</div>
                <div>{location.isStale ? 'STALE INFORMATION — CONFIRM BEFORE TRAVEL' : location.confirmedSafeDestination ? 'AUTHORITY VERIFIED' : 'NOT A CONFIRMED SAFE DESTINATION'}</div>
              </div>
            </Popup>
            <Tooltip direction="top" opacity={1}>{location.name}</Tooltip>
          </Marker>
        ))}
        {startingPoint && validCoordinates(...startingPoint.position) ? (
          <Marker position={startingPoint.position} icon={startIcon}>
            <Popup>{startingPoint.label}</Popup>
            <Tooltip direction="top" opacity={1}>{startingPoint.label}</Tooltip>
          </Marker>
        ) : null}
      </MapContainer>
    </div>
  )
}
