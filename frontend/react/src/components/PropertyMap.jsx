import { MapContainer, TileLayer, Marker, Circle, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "../utils/leafletIcons";

function PropertyMap({
  latitude,
  longitude,
  listingType = "sale",
  rentalType = null,
  zoom = 15,
  height = "250px",
}) {
  // =========================================
  // Guard against missing coordinates
  // =========================================
  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);

  if (
    latitude === null ||
    longitude === null ||
    latitude === undefined ||
    longitude === undefined ||
    isNaN(lat) ||
    isNaN(lng)
  ) {
    return null;
  }

  const position = [lat, lng];

  // =========================================
  // Determine display mode
  // =========================================
  // Personal rentals: show a large circle (neighborhood)
  // Sales + Business rentals: show an exact pin
  const isApproximate = listingType === "rent" && rentalType === "personal";

  // Circle radius in meters — roughly covers a neighborhood
  const CIRCLE_RADIUS = 400;

  return (
    <div
      style={{
        height: height,
        width: "100%",
        borderRadius: "8px",
        overflow: "hidden",
        border: "1px solid #dee2e6",
      }}
    >
      <MapContainer
        center={position}
        zoom={zoom}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {isApproximate ? (
          // Personal rental — large circle covering the neighborhood
          <Circle
            center={position}
            radius={CIRCLE_RADIUS}
            pathOptions={{
              color: "#0d6efd",
              fillColor: "#0d6efd",
              fillOpacity: 0.15,
              weight: 2,
            }}
          >
            <Popup>
              <strong>Approximate location</strong>
              <br />
              <span style={{ fontSize: "12px", color: "#6c757d" }}>
                Exact location revealed after booking
              </span>
            </Popup>
          </Circle>
        ) : (
          // Sale + Business rental — exact pin
          <Marker position={position}>
            <Popup>
              <strong>Property location</strong>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}

export default PropertyMap;