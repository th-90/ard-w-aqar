import { useState, useRef } from "react";
import {
  FaTrash,
  FaRegStar,
  FaWifi,
  FaSnowflake,
  FaCouch,
  FaPaw,
  FaSmoking,
  FaParking,
  FaBriefcase,
  FaConciergeBell,
  FaUtensils,
} from "react-icons/fa";
import { getAmenitiesForType } from "../config/amenities";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  PROPERTY_IMAGE_ACCEPT,
  validateImageFiles,
} from "../services/imageValidation";
import "../utils/leafletIcons";

const DEFAULT_CENTER = [31.9539, 35.9106];
const DEFAULT_ZOOM = 12;

// Map click handler component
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

// Map icon names from config to actual components
const ICON_MAP = {
  FaWifi,
  FaSnowflake,
  FaCouch,
  FaPaw,
  FaSmoking,
  FaParking,
  FaBriefcase,
  FaConciergeBell,
  FaUtensils,
};

const MAX_PHOTOS = 15;

function EditPropertyForm({ property, onUpdate, onCancel }) {
  var prop = property || {};

  // =========================================
  // Basic info state
  // =========================================
  const [category, setCategory] = useState(prop.listing_type || "sale");
  const [rentalType, setRentalType] = useState(prop.rental_type || "personal");
  const [rentalDuration, setRentalDuration] = useState(prop.rental_duration || "long_term");
  const [name, setName] = useState(prop.name || "");
  const [location, setLocation] = useState(prop.location || "");
  const [price, setPrice] = useState(prop.price || "");
  const [area, setArea] = useState(prop.area || "");
  const [propertyType, setPropertyType] = useState((prop.type || "apartment").toLowerCase());
  const [bedrooms, setBedrooms] = useState(prop.bedrooms || "");
  const [bathrooms, setBathrooms] = useState(prop.bathrooms || "");
  const [floors, setFloors] = useState(prop.floors || "");
  const [apartments, setApartments] = useState(prop.apartments || "");
  const [roommates, setRoommates] = useState(prop.roommates || "");
  const [videoUrl, setVideoUrl] = useState(prop.video_url || "");
  // Location state
  const [address, setAddress] = useState(prop.address || "");
  const [latitude, setLatitude] = useState(prop.latitude || null);
  const [longitude, setLongitude] = useState(prop.longitude || null);

  // Map center — defaults to property's coords, falls back to Amman
  const [mapCenter, setMapCenter] = useState(
    prop.latitude && prop.longitude
      ? [parseFloat(prop.latitude), parseFloat(prop.longitude)]
      : DEFAULT_CENTER
  );
  const [mapKey, setMapKey] = useState(0);

  // =========================================
  // Amenities state (rentals only)
  // =========================================
  const initialAmenities = prop.amenities || {};
  const [amenityValues, setAmenityValues] = useState(() => {
    const values = {};
    // Initialize based on listing type
    const listingType =
      prop.rental_type === "business" ? "rent-business" : "rent-personal";
    const config = getAmenitiesForType(listingType);
    config.forEach((amenity) => {
      values[amenity.slug] = initialAmenities[amenity.slug] === true;
    });
    return values;
  });

  function toggleAmenity(slug) {
    setAmenityValues((prev) => ({ ...prev, [slug]: !prev[slug] }));
  }

  // =========================================
  // Photo management state
  // =========================================
  const existingPhotos = prop.photos || [];
  const [photosToDelete, setPhotosToDelete] = useState(new Set());
  const [newPrimaryId, setNewPrimaryId] = useState(null); // photo ID or null
  const [newPhotos, setNewPhotos] = useState([]); // array of { file, previewUrl }
  const fileInputRef = useRef(null);

  const totalExistingAfterDelete = existingPhotos.length - photosToDelete.size;
  const totalPhotos = totalExistingAfterDelete + newPhotos.length;

  function toggleDelete(photoId) {
    setPhotosToDelete((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      return next;
    });

    // If marking primary for deletion, clear the "new primary" if it was this one
    if (!photosToDelete.has(photoId) && newPrimaryId === photoId) {
      setNewPrimaryId(null);
    }
  }

  function setPrimary(photoId) {
    if (photosToDelete.has(photoId)) return; // can't set a deleted one as primary
    setNewPrimaryId(photoId);
  }

  async function handleFileSelect(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;
    if (fileInputRef.current) fileInputRef.current.value = "";

    const { validFiles, errors } = await validateImageFiles(files, "property");

    if (validFiles.length === 0) {
      alert(errors.join(" ") || "Please select a valid image.");
      return;
    }

    if (totalPhotos + validFiles.length > MAX_PHOTOS) {
      alert(`You can only have up to ${MAX_PHOTOS} photos. You currently have ${totalPhotos}.`);
      return;
    }

    const newOnes = validFiles.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setNewPhotos((prev) => [...prev, ...newOnes]);

    if (errors.length > 0) {
      alert(errors.join(" "));
    }
  }

  function removeNewPhoto(index) {
    setNewPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  // =========================================
  // Location handlers
  // =========================================
  function handlePositionChange(lat, lng) {
    setLatitude(lat.toFixed(7));
    setLongitude(lng.toFixed(7));
    setMapCenter([lat, lng]);
    setMapKey((k) => k + 1);
  }

  function handleAddressChange(value) {
    setAddress(value);
  }

  // =========================================
  // Submit
  // =========================================
  function handleSubmit(event) {
    event.preventDefault();

    // Basic info payload
    const updatedProperty = {
      listing_type: category,
      name: name,
      location: location,
      address: address || null,
      latitude: latitude || null,
      longitude: longitude || null,
      price: price,
      area: area,
      video_url: videoUrl || null,
    };

    if (category === "sale") {
      updatedProperty.type = propertyType.toLowerCase();
      updatedProperty.bedrooms = bedrooms;
      updatedProperty.bathrooms = bathrooms;
      updatedProperty.floors = floors;
      updatedProperty.apartments = apartments;
    }

    if (category === "rent") {
      updatedProperty.rental_type = rentalType;
      updatedProperty.rental_duration = rentalDuration;
      updatedProperty.type = "apartment";
      updatedProperty.bedrooms = bedrooms;
      updatedProperty.bathrooms = bathrooms;
      updatedProperty.roommates = roommates;
      // Include amenities
      updatedProperty.amenities = amenityValues;
    }

    // Photo payload
    const photoPayload = {
      deletePhotoIds: Array.from(photosToDelete),
      newPrimaryPhotoId: newPrimaryId,
      newPhotos: newPhotos.map((p) => p.file),
    };

    onUpdate(prop.id, updatedProperty, photoPayload);
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* =========================================
          PHOTO MANAGEMENT SECTION
          ========================================= */}
      <div className="mb-4">
        <label className="form-label fw-semibold">
          Photos ({totalPhotos} / {MAX_PHOTOS})
        </label>

        {existingPhotos.length === 0 && newPhotos.length === 0 ? (
          <p className="text-muted small mb-2">No photos yet.</p>
        ) : (
          <div className="d-flex flex-wrap gap-2 mb-2">
            {/* Existing photos */}
            {existingPhotos.map((photo) => {
              const marked = photosToDelete.has(photo.id);
              const isPrimary = newPrimaryId
                ? newPrimaryId === photo.id
                : photo.is_primary && !photosToDelete.has(photo.id);

              return (
                <div
                  key={`existing-${photo.id}`}
                  style={{
                    position: "relative",
                    width: "100px",
                    height: "100px",
                    borderRadius: "8px",
                    overflow: "hidden",
                    border: isPrimary ? "3px solid #0d6efd" : "1px solid #dee2e6",
                    opacity: marked ? 0.5 : 1,
                    transition: "opacity 0.2s",
                  }}
                >
                  <img
                    src={photo.url}
                    alt="Property"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    loading="lazy"
                  />

                  {/* Primary badge */}
                  {isPrimary && (
                    <span
                      className="badge bg-primary position-absolute"
                      style={{ top: "4px", left: "4px", fontSize: "9px" }}
                    >
                      PRIMARY
                    </span>
                  )}

                  {/* Red overlay if marked for deletion */}
                  {marked && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: "rgba(220, 53, 69, 0.6)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "white",
                      }}
                    >
                      <FaTrash size={20} />
                    </div>
                  )}

                  {/* Star button (set as primary) */}
                  {!marked && !isPrimary && (
                    <button
                      type="button"
                      onClick={() => setPrimary(photo.id)}
                      title="Set as display photo"
                      style={{
                        position: "absolute",
                        top: "4px",
                        right: "4px",
                        background: "rgba(255,255,255,0.9)",
                        border: "none",
                        borderRadius: "50%",
                        width: "24px",
                        height: "24px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                      }}
                    >
                      <FaRegStar size={12} />
                    </button>
                  )}

                  {/* Checkbox for delete */}
                  <label
                    style={{
                      position: "absolute",
                      bottom: "4px",
                      left: "4px",
                      background: "rgba(255,255,255,0.9)",
                      borderRadius: "4px",
                      padding: "2px 6px",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      cursor: "pointer",
                      fontSize: "10px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={marked}
                      onChange={() => toggleDelete(photo.id)}
                    />
                    Delete
                  </label>
                </div>
              );
            })}

            {/* New photos (previews) */}
            {newPhotos.map((photo, index) => (
              <div
                key={`new-${index}`}
                style={{
                  position: "relative",
                  width: "100px",
                  height: "100px",
                  borderRadius: "8px",
                  overflow: "hidden",
                  border: "2px dashed #198754",
                }}
              >
                <img
                  src={photo.previewUrl}
                  alt="New"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  loading="lazy"
                />
                <span
                  className="badge bg-success position-absolute"
                  style={{ top: "4px", left: "4px", fontSize: "9px" }}
                >
                  NEW
                </span>
                <button
                  type="button"
                  onClick={() => removeNewPhoto(index)}
                  style={{
                    position: "absolute",
                    top: "4px",
                    right: "4px",
                    background: "rgba(220, 53, 69, 0.9)",
                    color: "white",
                    border: "none",
                    borderRadius: "50%",
                    width: "22px",
                    height: "22px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    fontSize: "12px",
                  }}
                >
                  ×
                </button>
              </div>
            ))}

            {/* Add new photos tile */}
            {totalPhotos < MAX_PHOTOS && (
              <label
                style={{
                  width: "100px",
                  height: "100px",
                  borderRadius: "8px",
                  border: "2px dashed #adb5bd",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: "24px",
                  color: "#6c757d",
                  backgroundColor: "#f8f9fa",
                }}
              >
                +
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={PROPERTY_IMAGE_ACCEPT}
                  multiple
                  onChange={handleFileSelect}
                  style={{ display: "none" }}
                />
              </label>
            )}
          </div>
        )}

        <div className="form-text small">
          JPG, PNG, WebP, HEIC, or HEIF. Max 5MB and 4000 × 4000 pixels. Files are also validated on the server.
        </div>
        <div className="form-text small">
          ✓ = Set as display photo. ☑ Delete = Remove on save. New photos upload on save.
        </div>
      </div>

      <hr />

      {/* =========================================
          BASIC INFO
          ========================================= */}
      <div className="mb-3">
        <label className="form-label">Category</label>
        <select
          className="form-select"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          required
        >
          <option value="sale">For Sale</option>
          <option value="rent">For Rent</option>
        </select>
      </div>

      {category === "rent" && (
        <div className="mb-3">
          <label className="form-label">Rental Type</label>
          <select
            className="form-select"
            value={rentalType}
            onChange={(event) => setRentalType(event.target.value)}
            required
          >
            <option value="personal">Personal (Airbnb/Booking style)</option>
            <option value="business">Business (Office/Pop-up)</option>
          </select>
        </div>
      )}

      {category === "rent" && (
        <div className="mb-3">
          <label className="form-label">Rental Duration</label>
          <select
            className="form-select"
            value={rentalDuration}
            onChange={(event) => setRentalDuration(event.target.value)}
            required
          >
            <option value="short_term">Short Term</option>
            <option value="long_term">Long Term</option>
          </select>
        </div>
      )}

      <div className="mb-3">
        <label className="form-label">Name</label>
        <input
          type="text"
          className="form-control"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>

      <div className="mb-3">
        <label className="form-label">Location</label>
        <input
          type="text"
          className="form-control"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          required
        />
      </div>

      <div className="row">
        <div className="col-md-6 mb-3">
          <label className="form-label">Price</label>
          <input
            type="number"
            className="form-control"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
          />
        </div>
        <div className="col-md-6 mb-3">
          <label className="form-label">Area (m²)</label>
          <input
            type="number"
            className="form-control"
            value={area}
            onChange={(event) => setArea(event.target.value)}
            required
          />
        </div>
      </div>

      {category === "sale" && (
        <>
          <div className="mb-3">
            <label className="form-label">Property Type</label>
            <select
              className="form-select"
              value={propertyType}
              onChange={(event) => setPropertyType(event.target.value)}
              required
            >
              <option value="apartment">Apartment</option>
              <option value="building">Building</option>
              <option value="land">Land</option>
            </select>
          </div>

          {propertyType === "apartment" && (
            <div className="row">
              <div className="col-md-6 mb-3">
                <label className="form-label">Bedrooms</label>
                <input
                  type="number"
                  className="form-control"
                  value={bedrooms}
                  onChange={(event) => setBedrooms(event.target.value)}
                />
              </div>
              <div className="col-md-6 mb-3">
                <label className="form-label">Bathrooms</label>
                <input
                  type="number"
                  className="form-control"
                  value={bathrooms}
                  onChange={(event) => setBathrooms(event.target.value)}
                />
              </div>
            </div>
          )}

          {propertyType === "building" && (
            <div className="row">
              <div className="col-md-6 mb-3">
                <label className="form-label">Floors</label>
                <input
                  type="number"
                  className="form-control"
                  value={floors}
                  onChange={(event) => setFloors(event.target.value)}
                />
              </div>
              <div className="col-md-6 mb-3">
                <label className="form-label">Apartments</label>
                <input
                  type="number"
                  className="form-control"
                  value={apartments}
                  onChange={(event) => setApartments(event.target.value)}
                />
              </div>
            </div>
          )}
        </>
      )}

      {category === "rent" && (
        <>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label className="form-label">Bedrooms</label>
              <input
                type="number"
                className="form-control"
                value={bedrooms}
                onChange={(event) => setBedrooms(event.target.value)}
              />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label">Bathrooms</label>
              <input
                type="number"
                className="form-control"
                value={bathrooms}
                onChange={(event) => setBathrooms(event.target.value)}
              />
            </div>
          </div>
          <div className="mb-3">
            <label className="form-label">Roommates</label>
            <input
              type="number"
              className="form-control"
              value={roommates}
              onChange={(event) => setRoommates(event.target.value)}
            />
          </div>
        </>
      )}

      {/* Video URL */}
      <div className="mb-3">
        <label className="form-label">YouTube Video URL (optional)</label>
        <input
          type="url"
          className="form-control"
          value={videoUrl}
          onChange={(event) => setVideoUrl(event.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
        />
        <div className="form-text small">
          Only YouTube links are supported
        </div>
      </div>

      {/* ========================= Location Section ========================= */}
      <hr />
      <div className="mb-4">
        <label className="form-label fw-semibold">Property Location</label>

        <div className="mb-3">
          <label className="form-label">Full Address</label>
          <input
            type="text"
            className="form-control"
            value={address}
            onChange={(e) => handleAddressChange(e.target.value)}
            placeholder="e.g., 123 King Hussein Street, Abdoun, Amman"
          />
        </div>

        <div className="row">
          <div className="col-md-6 mb-3">
            <label className="form-label">Latitude</label>
            <input
              type="number"
              step="0.0000001"
              className="form-control"
              value={latitude || ""}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="e.g., 31.9539854"
            />
          </div>
          <div className="col-md-6 mb-3">
            <label className="form-label">Longitude</label>
            <input
              type="number"
              step="0.0000001"
              className="form-control"
              value={longitude || ""}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="e.g., 35.8792814"
            />
          </div>
        </div>

        <div className="mb-3">
          <label className="form-label">Adjust Pin on Map</label>
          <div
            style={{
              height: "300px",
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
                position={
                  latitude && longitude
                    ? [parseFloat(latitude), parseFloat(longitude)]
                    : null
                }
                onPositionChange={handlePositionChange}
              />
            </MapContainer>
          </div>
          <div className="form-text small">
            Click the map to drop a pin. Drag the pin to adjust.
          </div>
        </div>
      </div>

      {/* Amenities (rentals only) */}
      {category === "rent" && (
        <div className="mb-4">
          <label className="form-label fw-semibold">Amenities</label>

          <div className="alert alert-info py-2 mb-3 small">
            ✨ Maximize your listing: Turn on everything your property offers. Renters love seeing complete amenity lists.
          </div>

          <div className="d-flex flex-column gap-2">
            {getAmenitiesForType(
              rentalType === "business" ? "rent-business" : "rent-personal"
            ).map((amenity) => {
              const Icon = ICON_MAP[amenity.icon];
              const isOn = amenityValues[amenity.slug];

              return (
                <div
                  key={amenity.slug}
                  className="d-flex align-items-center justify-content-between p-2"
                  style={{
                    border: "1px solid #dee2e6",
                    borderRadius: "8px",
                    backgroundColor: isOn ? "rgba(13, 110, 253, 0.05)" : "#fff",
                    cursor: "pointer",
                    transition: "background-color 0.2s",
                  }}
                  onClick={() => toggleAmenity(amenity.slug)}
                >
                  <div className="d-flex align-items-center gap-2">
                    {Icon && (
                      <Icon size={16} color={isOn ? "#0d6efd" : "#6c757d"} />
                    )}
                    <span
                      style={{
                        fontWeight: isOn ? "600" : "400",
                        color: isOn ? "#0d6efd" : "#212529",
                        fontSize: "14px",
                      }}
                    >
                      {amenity.label}
                    </span>
                  </div>

                  <div
                    className="form-check form-switch mb-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      className="form-check-input"
                      type="checkbox"
                      role="switch"
                      checked={isOn || false}
                      onChange={() => toggleAmenity(amenity.slug)}
                      style={{ cursor: "pointer" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="d-flex gap-2">
        <button type="submit" className="btn btn-primary">
          Update Property
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default EditPropertyForm;