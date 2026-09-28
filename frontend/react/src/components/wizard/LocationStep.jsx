import { useState, useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "../../utils/leafletIcons";

// Default center of the map (Amman, Jordan)
const DEFAULT_CENTER = [31.9539, 35.9106];
const DEFAULT_ZOOM = 12;

// Component to handle map click events for placing the pin
function LocationPicker({ position, onPositionChange }) {
    useMapEvents({
        click(e) {
            onPositionChange(e.latlng.lat, e.latlng.lng);
        },
    });

    if (!position) return null;

    return (
        <Marker
            position={position}
            draggable={true}
            eventHandlers={{
                dragend: (e) => {
                    const marker = e.target;
                    const { lat, lng } = marker.getLatLng();
                    onPositionChange(lat, lng);
                },
            }}
        />
    );
}

function LocationStep({ initialData, onNext, onBack }) {
    const initial = initialData || {};

    // =========================================
    // Mode: "address" or "coordinates"
    // =========================================
    const [mode, setMode] = useState(
        initial._mode || (initial.latitude && initial.longitude ? "coordinates" : "address")
    );

    // =========================================
    // Form state
    // =========================================
    const [address, setAddress] = useState(initial.address || "");
    const [latitude, setLatitude] = useState(initial.latitude || null);
    const [longitude, setLongitude] = useState(initial.longitude || null);

    // =========================================
    // Map state
    // =========================================
    const [mapCenter, setMapCenter] = useState(
        initial.latitude && initial.longitude
            ? [parseFloat(initial.latitude), parseFloat(initial.longitude)]
            : DEFAULT_CENTER
    );
    const [mapKey, setMapKey] = useState(0); // force map refresh on center change

    // =========================================
    // Convert coords to position array
    // =========================================
    const position =
        latitude !== null && longitude !== null && !isNaN(latitude) && !isNaN(longitude)
            ? [parseFloat(latitude), parseFloat(longitude)]
            : null;

    // =========================================
    // Handlers
    // =========================================
    function handlePositionChange(lat, lng) {
        setLatitude(lat.toFixed(7));
        setLongitude(lng.toFixed(7));
        setMapCenter([lat, lng]);
        setMapKey((k) => k + 1); // refresh map
    }

    function handleCoordinateInput(latValue, lngValue) {
        setLatitude(latValue);
        setLongitude(lngValue);

        const lat = parseFloat(latValue);
        const lng = parseFloat(lngValue);

        if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
            setMapCenter([lat, lng]);
            setMapKey((k) => k + 1);
        }
    }

    function handleNext(event) {
        event.preventDefault();

        onNext({
            address: address || null,
            latitude: latitude || null,
            longitude: longitude || null,
            _mode: mode,
        });
    }

    return (
        <form onSubmit={handleNext}>
            {/* ========================= Mode Toggle ========================= */}
            <div className="mb-4">
                <label className="form-label fw-semibold">How would you like to set the location?</label>
                <select
                    className="form-select"
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                >
                    <option value="address">Type address and drop a pin on the map</option>
                    <option value="coordinates">Enter latitude and longitude directly</option>
                </select>
                <div className="form-text small">
                    Coordinates mode is useful for land plots and areas without a street address.
                </div>
            </div>

            {/* ========================= Address Mode ========================= */}
            {mode === "address" && (
                <div className="mb-3">
                    <label className="form-label">Full Address</label>
                    <input
                        type="text"
                        className="form-control"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="e.g., 123 King Hussein Street, Abdoun, Amman"
                    />
                    <div className="form-text small">
                        Then click on the map below to drop a pin on the exact location.
                    </div>
                </div>
            )}

            {/* ========================= Coordinate Mode ========================= */}
            {mode === "coordinates" && (
                <div className="row">
                    <div className="col-md-6 mb-3">
                        <label className="form-label">Latitude</label>
                        <input
                            type="number"
                            step="0.0000001"
                            className="form-control"
                            value={latitude || ""}
                            onChange={(e) => handleCoordinateInput(e.target.value, longitude || "")}
                            placeholder="e.g., 31.9539854"
                            min="-90"
                            max="90"
                        />
                    </div>
                    <div className="col-md-6 mb-3">
                        <label className="form-label">Longitude</label>
                        <input
                            type="number"
                            step="0.0000001"
                            className="form-control"
                            value={longitude || ""}
                            onChange={(e) => handleCoordinateInput(latitude || "", e.target.value)}
                            placeholder="e.g., 35.8792814"
                            min="-180"
                            max="180"
                        />
                    </div>
                </div>
            )}

            {/* ========================= Map ========================= */}
            <div className="mb-3">
                <label className="form-label">Location on Map</label>
                <div
                    style={{
                        height: "350px",
                        borderRadius: "8px",
                        overflow: "hidden",
                        border: "1px solid #dee2e6",
                    }}
                >
                    <MapContainer
                        key={mapKey}
                        center={mapCenter}
                        zoom={DEFAULT_ZOOM}
                        scrollWheelZoom={true}
                        style={{ height: "100%", width: "100%" }}
                    >
                        <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />
                        <LocationPicker
                            position={position}
                            onPositionChange={handlePositionChange}
                        />
                    </MapContainer>
                </div>
                <div className="form-text small">
                    {mode === "address"
                        ? "Click anywhere on the map to drop the pin. Drag the pin to adjust."
                        : "Map updates as you type valid coordinates."}
                </div>
            </div>

            {/* ========================= Coordinates Display ========================= */}
            {latitude && longitude && (
                <div className="alert alert-info py-2 mb-3">
                    <small>
                        <strong>Selected coordinates:</strong> {latitude}, {longitude}
                    </small>
                </div>
            )}

            {/* ========================= Buttons ========================= */}
            <div className="d-flex gap-2 justify-content-between">
                <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={onBack}
                >
                    ← Back
                </button>
                <button type="submit" className="btn btn-primary">
                    Next →
                </button>
            </div>
        </form>
    );
}

export default LocationStep;