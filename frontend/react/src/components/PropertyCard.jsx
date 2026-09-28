import { useState, useEffect, memo } from "react";
import {
  FaHeart,
  FaRegHeart,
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
import { toggleFavourite } from "../services/propertyFavourite";
import { getAmenitiesForType } from "../config/amenities";
import PropertyCardDetails from "./PropertyCardDetails";
import RatingDisplay from "./RatingDisplay";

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

function PropertyCard({ property, isAuthenticated, favouriteIds = [], onToggleFavourite, skipApiCall = false }) {
  var prop = property || {}
  const [favourite, setFavourite] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const isLoggedIn = isAuthenticated;

  useEffect(() => {
    if (isLoggedIn && favouriteIds) {
      // favouriteIds is now: { sale: [...], rent_personal: [...], rent_business: [...] }
      let type = "sale";
      if (prop.listing_type === "rent") {
        type = prop.rental_type === "business" ? "rent_business" : "rent_personal";
      }
      const idsForType = favouriteIds[type] || [];
      setFavourite(idsForType.includes(prop.id));
    }
  }, [prop.id, prop.listing_type, prop.rental_type, isLoggedIn, favouriteIds]);

  async function handleFavourite(e) {
    e.stopPropagation();
    if (!isLoggedIn) return;

    let type = "sale";
    if (prop.listing_type === "rent") {
      type = prop.rental_type === "business" ? "rent_business" : "rent_personal";
    }

    if (skipApiCall) {
      // Controlled mode: just toggle local visual state and notify parent
      const newState = !favourite;
      setFavourite(newState);
      if (onToggleFavourite) {
        onToggleFavourite(type, prop.id, newState);
      }
      return;
    }

    // Normal mode: hit the API immediately
    const result = await toggleFavourite(type, prop.id);
    setFavourite(result.is_favourite);

    if (onToggleFavourite) {
      onToggleFavourite(type, prop.id, result.is_favourite);
    }
  }

  function handleCardClick() {
    setShowDetails(true);
  }

  function getTypeLabel() {
    if (prop.listing_type === "rent") {
      if (prop.rental_type === "business") return "Business Rental";
      return "Personal Rental";
    }

    var type = prop.type || "Apartment"
    const normalizedType = String(type).trim().toLowerCase()
    if (normalizedType === "apartment") return "Apartment"
    if (normalizedType === "building") return "Building"
    if (normalizedType === "land") return "Land"
    return type || "Apartment"
  }

  function getTypeBadgeClass(type) {
    // Handle both uppercase and lowercase
    const normalizedType = String(type || "").trim().toLowerCase();

    if (prop.listing_type === "rent") {
      if (prop.rental_type === "business") return "bg-warning text-dark";
      return "bg-info text-dark";
    }

    if (normalizedType === "apartment") return "bg-primary"
    if (normalizedType === "building") return "bg-warning text-dark"
    if (normalizedType === "land") return "bg-success"
    return "bg-secondary"
  }

  function getSpecs() {
    const specs = [];
    const normalizedType = String(prop.type || "").trim().toLowerCase();

    if (prop.listing_type === "rent") {
      if (prop.rental_duration) {
        const duration = String(prop.rental_duration).trim().toLowerCase();
        specs.push({
          label: "Duration",
          value: duration === "short_term" ? "Short Term" : "Long Term",
        });
      }
      if (prop.bedrooms) specs.push({ label: "Beds", value: prop.bedrooms })
      if (prop.bathrooms) specs.push({ label: "Baths", value: prop.bathrooms })
      if (prop.area) specs.push({ label: "m²", value: prop.area })
      if (prop.roommates) specs.push({ label: "Roommates", value: prop.roommates })
    } else if (normalizedType === "building") {
      if (prop.floors) specs.push({ label: "Floors", value: prop.floors })
      if (prop.apartments) specs.push({ label: "Apts", value: prop.apartments })
      if (prop.area) specs.push({ label: "m²", value: prop.area })
    } else if (normalizedType === "apartment") {
      if (prop.bedrooms) specs.push({ label: "Beds", value: prop.bedrooms })
      if (prop.bathrooms) specs.push({ label: "Baths", value: prop.bathrooms })
      if (prop.area) specs.push({ label: "m²", value: prop.area })
    } else if (normalizedType === "land") {
      if (prop.area) specs.push({ label: "m²", value: prop.area })
    }

    return specs;
  }

  function renderAmenities() {
    const listingType =
      prop.rental_type === "business" ? "rent-business" : "rent-personal";

    const amenityConfig = getAmenitiesForType(listingType);
    const amenityValues = prop.amenities || {};

    return (
      <div
        className="property-amenities"
        style={{
          marginTop: "12px",
          paddingTop: "12px",
          borderTop: "1px solid #dee2e6",
        }}
      >
        <div
          style={{
            fontSize: "11px",
            textTransform: "uppercase",
            color: "#6c757d",
            fontWeight: "600",
            marginBottom: "8px",
            letterSpacing: "0.5px",
          }}
        >
          Amenities
        </div>
        <div className="d-flex flex-wrap gap-2">
          {amenityConfig.map((amenity) => {
            const Icon = ICON_MAP[amenity.icon];
            const isAvailable = amenityValues[amenity.slug] === true;

            return (
              <span
                key={amenity.slug}
                className="d-inline-flex align-items-center gap-1"
                style={{
                  fontSize: "12px",
                  color: isAvailable ? "#212529" : "#adb5bd",
                  textDecoration: isAvailable ? "none" : "line-through",
                }}
                title={amenity.label}
              >
                {Icon && (
                  <Icon
                    size={12}
                    color={isAvailable ? "#0d6efd" : "#adb5bd"}
                  />
                )}
                <span>{amenity.label}</span>
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="property-card position-relative" onClick={handleCardClick} style={{ cursor: 'pointer' }}>
        {isLoggedIn && (
          <button
            onClick={handleFavourite}
            className="favourite-btn"
            style={{
              position: 'absolute',
              top: '10px',
              left: '10px',
              zIndex: 10,
              background: 'rgba(255, 255, 255, 0.9)',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
            }}
          >
            {favourite ? <FaHeart color="red" size={18} /> : <FaRegHeart size={18} />}
          </button>
        )}

        <div className="card-image" style={{ backgroundColor: '#f0f0f0', height: '200px' }}>
          {prop.primary_photo_url ? (
            <img
              src={prop.primary_photo_url}
              alt={prop.name || "Property"}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              loading="lazy"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
          ) : prop.image_url ? (
            <img
              src={prop.image_url}
              alt={prop.name || "Property"}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              loading="lazy"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
          ) : (
            <div style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#f0f0f0',
              color: '#999',
              fontSize: '14px'
            }}>
              {prop.name || "Property"}
            </div>
          )}
        </div>

        <span className={"badge " + getTypeBadgeClass(prop.type)}>
          {getTypeLabel()}
        </span>

        <div className="property-card-body">
          <div className="property-price">
            {prop?.price || 0} JOD
            {prop.listing_type === "rent" && (prop.rental_type === "business" ? " / day" : " / night")}
          </div>
          <RatingDisplay
            avgRating={prop.avg_listing_rating}
            totalRatings={prop.total_ratings}
            variant="compact"
          />
          <div className="property-title">{prop?.name || "Unnamed Property"}</div>
          <div className="property-location">{prop?.location || "Location not specified"}</div>
          <div className="property-specs">
            {getSpecs().map((spec) => (
              <div className="property-spec" key={spec.label}>
                <strong>{spec.value}</strong>
                {spec.label}
              </div>
            ))}
          </div>

          {/* Amenities (rentals only) */}
          {prop.listing_type === "rent" && renderAmenities()}
        </div>
      </div>

      {showDetails && (
        <PropertyCardDetails
          property={prop}
          onClose={() => setShowDetails(false)}
        />
      )}
    </>
  )
}

export default memo(PropertyCard);
