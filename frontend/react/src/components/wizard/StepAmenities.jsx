import { useState } from "react";
import { getAmenitiesForType } from "../../config/amenities";
import {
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

function StepAmenities({ listingType, initialData, onNext, onBack }) {
  const amenitiesList = getAmenitiesForType(listingType);

  // Initial state: user's prior selections or empty object
  const [values, setValues] = useState(() => {
    const initial = {};
    amenitiesList.forEach((amenity) => {
      initial[amenity.slug] = initialData?.[amenity.slug] ?? false;
    });
    return initial;
  });

  // Descriptions (deferred to post-demo, but the state is here)
  const [descriptions, setDescriptions] = useState(() => {
    const initial = {};
    amenitiesList.forEach((amenity) => {
      initial[amenity.slug] = initialData?.[`${amenity.slug}_description`] ?? "";
    });
    return initial;
  });

  function toggleAmenity(slug) {
    setValues((prev) => ({ ...prev, [slug]: !prev[slug] }));
  }

  function handleNext(event) {
    event.preventDefault();

    // Build payload: { wifi: true, ac: false, ... }
    // Descriptions are stored separately but kept for future use
    const payload = { ...values };

    // Attach descriptions if present
    Object.keys(descriptions).forEach((slug) => {
      if (descriptions[slug]) {
        payload[`${slug}_description`] = descriptions[slug];
      }
    });

    onNext(payload);
  }

  return (
    <form onSubmit={handleNext}>
      {/* Info message */}
      <div className="alert alert-info mb-4" role="alert">
        ✨ Maximize your listing: Turn on everything your property offers.
        Renters love seeing complete amenity lists.
      </div>

      {/* Amenity toggles */}
      <div className="amenities-list mb-4">
        {amenitiesList.map((amenity) => {
          const Icon = ICON_MAP[amenity.icon];
          const isOn = values[amenity.slug];

          return (
            <div
              key={amenity.slug}
              className="amenity-row d-flex align-items-center justify-content-between p-3 mb-2"
              style={{
                border: "1px solid #dee2e6",
                borderRadius: "8px",
                backgroundColor: isOn ? "rgba(13, 110, 253, 0.05)" : "#fff",
                transition: "background-color 0.2s",
                cursor: "pointer",
              }}
              onClick={() => toggleAmenity(amenity.slug)}
            >
              <div className="d-flex align-items-center gap-3">
                {Icon && <Icon size={20} color={isOn ? "#0d6efd" : "#6c757d"} />}
                <span
                  style={{
                    fontWeight: isOn ? "600" : "400",
                    color: isOn ? "#0d6efd" : "#212529",
                  }}
                >
                  {amenity.label}
                </span>
              </div>

              {/* Toggle switch */}
              <div
                className="form-check form-switch mb-0"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  checked={isOn}
                  onChange={() => toggleAmenity(amenity.slug)}
                  style={{ cursor: "pointer" }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Buttons */}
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

export default StepAmenities;