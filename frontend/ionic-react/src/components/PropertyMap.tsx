import { useState } from 'react'
import { MapContainer, TileLayer, Marker, Circle, Popup } from 'react-leaflet'
import L from 'leaflet'
import markerIcon2xUrl from 'leaflet/dist/images/marker-icon-2x.png'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png'
import 'leaflet/dist/leaflet.css'

export interface PropertyMapProps {
  latitude?: number | null
  longitude?: number | null
  listingType?: string
  rentalType?: string | null
  zoom?: number
  height?: string
}

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2xUrl,
  iconUrl: markerIconUrl,
  shadowUrl: markerShadowUrl,
})

const PERSONAL_RENTAL_RADIUS_METERS = 400

export function PropertyMap({
  latitude,
  longitude,
  listingType = 'sale',
  rentalType = null,
  zoom = 15,
  height = '250px',
}: PropertyMapProps) {
  const [mapFailed, setMapFailed] = useState(false)

  const lat = Number(latitude)
  const lng = Number(longitude)

  if (
    latitude === null ||
    longitude === null ||
    latitude === undefined ||
    longitude === undefined ||
    Number.isNaN(lat) ||
    Number.isNaN(lng)
  ) {
    return null
  }

  const position: [number, number] = [lat, lng]
  const isApproximate = listingType === 'rent' && rentalType === 'personal'

  return (
    <div
      style={{
        position: 'relative',
        height,
        width: '100%',
        borderRadius: '18px',
        overflow: 'hidden',
        border: '1px solid var(--awa-border, #dae0e9)',
        background: 'var(--awa-card-bg, #ffffff)',
        boxShadow:
          '0 10px 28px rgba(15, 23, 42, 0.10), 0 2px 6px rgba(15, 23, 42, 0.04)',
      }}
    >
      {mapFailed && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 500,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            background: 'var(--awa-surface-muted, #f8fafc)',
            color: 'var(--awa-text-muted, #64748b)',
            fontSize: 13,
            textAlign: 'center',
            padding: 16,
          }}
        >
          <span style={{ fontWeight: 700, color: 'var(--awa-text-primary, #0f172a)' }}>
            Map failed to load
          </span>
          <span style={{ fontSize: 12 }}>Check your connection and try again.</span>
        </div>
      )}

      <MapContainer
        center={position}
        zoom={zoom}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: () => setMapFailed(true),
          }}
        />

        {isApproximate ? (
          <Circle
            center={position}
            radius={PERSONAL_RENTAL_RADIUS_METERS}
            pathOptions={{
              color: '#0d6efd',
              fillColor: '#0d6efd',
              fillOpacity: 0.15,
              weight: 2,
            }}
          >
            <Popup>
              <strong>Approximate location</strong>
              <br />
              <span style={{ fontSize: '12px', color: '#6c757d' }}>
                Exact location revealed after booking
              </span>
            </Popup>
          </Circle>
        ) : (
          <Marker position={position}>
            <Popup>
              <strong>Property location</strong>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  )
}

export default PropertyMap