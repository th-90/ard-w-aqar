import { useState } from "react";
import {
  FaChevronLeft,
  FaChevronRight,
  FaCheck,
  FaTimes,
  FaUserCircle,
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
import PhotosLightbox from "./PhotosLightbox";
import { getAmenitiesForType } from "../config/amenities";
import PropertyMap from "./PropertyMap";
import RentalReservationModal from "./RentalReservationModal";
import RatingDisplay from "./RatingDisplay";
import ReviewsListModal from "./ReviewsListModal";
import { useAuth } from "../contexts/AuthContext";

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

function PropertyCardDetails({ property, onClose, booking }) {
  var prop = property || {}
  const { user: currentUser } = useAuth()

  // =========================================
  // Photo gallery state
  // =========================================
  const photos = prop.photos || [];
  const hasPhotos = photos.length > 0;

  // Index of the currently displayed photo in the gallery
  const primaryIndex = photos.findIndex((p) => p.is_primary);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(
    primaryIndex >= 0 ? primaryIndex : 0
  );

  // Lightbox open/closed
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Reservation modal open/closed
  const [reservationOpen, setReservationOpen] = useState(false);

  // Reviews modal open/closed
  const [reviewsOpen, setReviewsOpen] = useState(false);

  // =========================================
  // Photo navigation helpers (wrap around)
  // =========================================
  function goToPrevPhoto(e) {
    if (e) e.stopPropagation();
    const total = photos.length;
    if (total === 0) return;
    setCurrentPhotoIndex((prev) => (prev - 1 + total) % total);
  }

  function goToNextPhoto(e) {
    if (e) e.stopPropagation();
    const total = photos.length;
    if (total === 0) return;
    setCurrentPhotoIndex((prev) => (prev + 1) % total);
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
    if (prop.listing_type === "rent") {
      if (prop.rental_type === "business") return "bg-warning text-dark";
      return "bg-info text-dark";
    }

    const normalizedType = String(type || "").trim().toLowerCase();

    if (normalizedType === "apartment") return "bg-primary"
    if (normalizedType === "building") return "bg-warning text-dark"
    if (normalizedType === "land") return "bg-success"
    return "bg-secondary"
  }

  function formatPrice(price) {
    if (!price) return "0 JOD"
    return Number(price).toLocaleString() + " JOD"
  }

  function formatRentalPrice(price) {
    const base = formatPrice(price)
    if (prop.listing_type === "rent") {
      if (prop.rental_type === "business") return base + " / day"
      return base + " / night"
    }
    return base
  }

  function getSpecs() {
    var specs = []
    const normalizedType = String(prop.type || "").trim().toLowerCase();
    const normalizedRentalType = String(prop.rental_type || "").trim().toLowerCase();
    const normalizedRentalDuration = String(prop.rental_duration || "").trim().toLowerCase();

    if (prop.listing_type === "rent") {
      specs.push({ label: "Rental Type", value: normalizedRentalType === "business" ? "Business" : "Personal" })
      specs.push({ label: "Duration", value: normalizedRentalDuration === "short_term" ? "Short Term" : "Long Term" })
      specs.push({ label: "Bedrooms", value: prop.bedrooms || "N/A" })
      specs.push({ label: "Bathrooms", value: prop.bathrooms || "N/A" })
      specs.push({ label: "Area", value: prop.area ? prop.area + " m²" : "N/A" })
      if (prop.roommates) specs.push({ label: "Roommates", value: prop.roommates })
    } else if (normalizedType === "apartment") {
      specs.push({ label: "Bedrooms", value: prop.bedrooms || "N/A" })
      specs.push({ label: "Bathrooms", value: prop.bathrooms || "N/A" })
      specs.push({ label: "Area", value: prop.area ? prop.area + " m²" : "N/A" })
    } else if (normalizedType === "building") {
      specs.push({ label: "Floors", value: prop.floors || "N/A" })
      specs.push({ label: "Apartments", value: prop.apartments || "N/A" })
      specs.push({ label: "Area", value: prop.area ? prop.area + " m²" : "N/A" })
    } else if (normalizedType === "land") {
      specs.push({ label: "Area", value: prop.area ? prop.area + " m²" : "N/A" })
    }
    return specs
  }

  function getYoutubeEmbedUrl(url) {
    if (!url) return null;

    // Match various YouTube URL formats
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        return `https://www.youtube.com/embed/${match[1]}`;
      }
    }

    return null;
  }

  // =========================================
  // Booking detail helpers (optional `booking` prop)
  // =========================================
  function formatBookingDate(value) {
    if (!value) return "—";
    const parts = String(value).split("-");
    if (parts.length !== 3) return value;
    const [y, m, d] = parts.map((n) => parseInt(n, 10));
    const dt = new Date(y, m - 1, d);
    if (Number.isNaN(dt.getTime())) return value;
    return dt.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function formatBookingMoney(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0 JOD";
    return n.toLocaleString("en-US", { minimumFractionDigits: 2 }) + " JOD";
  }

  function formatBookedAt(value) {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return value || "—";
    return dt.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getBookingStatus(status) {
    switch (status) {
      case "completed":
        return { cls: "bg-success", label: "Completed" };
      case "confirmed":
        return { cls: "bg-primary", label: "Confirmed" };
      case "pending":
        return { cls: "bg-warning text-dark", label: "Pending" };
      case "cancelled":
        return { cls: "bg-secondary", label: "Cancelled" };
      default:
        return { cls: "bg-secondary", label: status || "Unknown" };
    }
  }

  // =========================================
  // Reservation helpers
  // =========================================
  function isReservable() {
    // Only short-term personal rentals
    return (
      prop.listing_type === "rent" &&
      prop.rental_type === "personal" &&
      prop.rental_duration === "short_term"
    );
  }

  function isOwner() {
    return currentUser.id === prop.user_id;
  }

  function isAuthenticated() {
    return Boolean(localStorage.getItem("auth_token"));
  }

  function handleReserveClick() {
    if (!isAuthenticated()) {
      window.location.href = "/login";
      return;
    }
    setReservationOpen(true);
  }

  function renderAmenities() {
    if (prop.listing_type !== "rent") return null;

    const listingType =
      prop.rental_type === "business" ? "rent-business" : "rent-personal";

    const amenityConfig = getAmenitiesForType(listingType);
    const amenityValues = prop.amenities || {};

    return (
      <div
        style={{
          borderTop: "1px solid #dee2e6",
          paddingTop: "16px",
          marginTop: "16px",
        }}
      >
        <h4 style={{ marginBottom: "12px", color: "#212529" }}>Amenities</h4>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
            gap: "12px",
          }}
        >
          {amenityConfig.map((amenity) => {
            const Icon = ICON_MAP[amenity.icon];
            const isAvailable = amenityValues[amenity.slug] === true;

            return (
              <div
                key={amenity.slug}
                style={{
                  backgroundColor: isAvailable ? "#f0f7ff" : "#f8f9fa",
                  borderRadius: "8px",
                  padding: "12px",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  border: isAvailable
                    ? "1px solid #cfe2ff"
                    : "1px solid #e9ecef",
                  opacity: isAvailable ? 1 : 0.65,
                }}
              >
                {Icon && (
                  <Icon
                    size={18}
                    color={isAvailable ? "#0d6efd" : "#adb5bd"}
                  />
                )}
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: "14px",
                      fontWeight: isAvailable ? "600" : "400",
                      color: isAvailable ? "#212529" : "#6c757d",
                    }}
                  >
                    {amenity.label}
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      color: isAvailable ? "#198754" : "#dc3545",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      marginTop: "2px",
                    }}
                  >
                    {isAvailable ? (
                      <>
                        <FaCheck size={10} /> Available
                      </>
                    ) : (
                      <>
                        <FaTimes size={10} /> Not available
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'white',
          borderRadius: '12px',
          padding: '24px',
          width: '600px',
          maxWidth: '90%',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
          maxHeight: '90vh',
          overflowY: 'auto'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '12px' }}>
          <h2 style={{ margin: 0, color: '#212529' }}>Property Details</h2>
          <div className="d-flex align-items-center gap-2">
            {/* Reserve button — only for short-term personal rentals, non-owner */}
            {isReservable() && !isOwner() && (
              <button
                onClick={handleReserveClick}
                className="btn btn-primary btn-sm"
                style={{
                  fontSize: '13px',
                  padding: '6px 14px',
                  whiteSpace: 'nowrap',
                }}
              >
                Reserve
              </button>
            )}

            {/* Contact host button — for other rentals */}
            {prop.listing_type === "rent" && !isReservable() && !isOwner() && (
              <button
                onClick={() => {
                  alert("Contact host feature coming soon.");
                }}
                className="btn btn-outline-primary btn-sm"
                style={{
                  fontSize: '13px',
                  padding: '6px 14px',
                  whiteSpace: 'nowrap',
                }}
              >
                Contact Host
              </button>
            )}

            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '24px',
                cursor: 'pointer',
                color: '#6c757d',
                padding: 0,
                lineHeight: 1,
              }}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        {/* ========================= Gallery ========================= */}
        {hasPhotos ? (
          <div style={{ marginBottom: "16px" }}>
            {/* Main image (clickable to open lightbox) */}
            <div
              onClick={() => setLightboxOpen(true)}
              style={{
                position: "relative",
                width: "100%",
                height: "300px",
                backgroundColor: "#f0f0f0",
                borderRadius: "8px",
                overflow: "hidden",
                cursor: "zoom-in",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={photos[currentPhotoIndex]?.url}
                alt={prop.name || "Property"}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                loading="lazy"
              />

              {/* Left arrow */}
              {photos.length > 1 && (
                <button
                  onClick={goToPrevPhoto}
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "rgba(0, 0, 0, 0.5)",
                    border: "none",
                    borderRadius: "50%",
                    width: "40px",
                    height: "40px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "white",
                    cursor: "pointer",
                    zIndex: 5,
                  }}
                  aria-label="Previous photo"
                >
                  <FaChevronLeft size={18} />
                </button>
              )}

              {/* Right arrow */}
              {photos.length > 1 && (
                <button
                  onClick={goToNextPhoto}
                  style={{
                    position: "absolute",
                    right: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "rgba(0, 0, 0, 0.5)",
                    border: "none",
                    borderRadius: "50%",
                    width: "40px",
                    height: "40px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "white",
                    cursor: "pointer",
                    zIndex: 5,
                  }}
                  aria-label="Next photo"
                >
                  <FaChevronRight size={18} />
                </button>
              )}

              {/* Photo counter (bottom-right) */}
              {photos.length > 1 && (
                <div
                  style={{
                    position: "absolute",
                    bottom: "12px",
                    right: "12px",
                    background: "rgba(0, 0, 0, 0.6)",
                    color: "white",
                    fontSize: "12px",
                    padding: "4px 10px",
                    borderRadius: "12px",
                    fontWeight: "500",
                    zIndex: 5,
                  }}
                >
                  {currentPhotoIndex + 1} / {photos.length}
                </div>
              )}
            </div>

            {/* Thumbnails (only if > 1 photo) */}
            {photos.length > 1 && (
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  marginTop: "12px",
                  overflowX: "auto",
                  paddingBottom: "4px",
                }}
              >
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    onClick={() => setCurrentPhotoIndex(index)}
                    style={{
                      flex: "0 0 auto",
                      width: "64px",
                      height: "64px",
                      padding: 0,
                      border:
                        index === currentPhotoIndex
                          ? "2px solid #0d6efd"
                          : "1px solid #dee2e6",
                      borderRadius: "6px",
                      overflow: "hidden",
                      cursor: "pointer",
                      backgroundColor: "#f8f9fa",
                    }}
                  >
                    <img
                      src={photo.url}
                      alt={`Thumbnail ${index + 1}`}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              width: "100%",
              height: "300px",
              backgroundColor: "#f0f0f0",
              borderRadius: "8px",
              marginBottom: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#f0f0f0",
                color: "#999",
                fontSize: "16px",
              }}
            >
              {prop.name || "Property"}
            </div>
          </div>
        )}

        <div style={{ marginBottom: '16px' }}>
          <span className={"badge " + getTypeBadgeClass(prop.type)}>
            {getTypeLabel()}
          </span>
          <span className="badge bg-secondary ms-2">
            {prop.listing_type === "rent" ? "For Rent" : "For Sale"}
          </span>
        </div>

        <h3 style={{ marginBottom: '8px', color: '#212529' }}>
          {prop.name || "Unnamed Property"}
        </h3>

        <RatingDisplay
          avgRating={prop.avg_listing_rating}
          totalRatings={prop.total_ratings}
          variant="full"
          size="md"
          onClick={() => setReviewsOpen(true)}
          label="Listing rating"
        />

        <p style={{ color: '#6c757d', marginBottom: '16px' }}>
          📍 {prop.location || "Location not specified"}
        </p>

        {/* ========================= Host Info ========================= */}
        {prop.host && (
          <div
            className="d-flex align-items-center gap-2 mb-3 pb-3"
            style={{ borderBottom: '1px solid #e9ecef' }}
          >
            {/* Host avatar */}
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                overflow: 'hidden',
                backgroundColor: '#f0f4f8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {prop.host.profile_picture_url ? (
                <img
                  src={prop.host.profile_picture_url}
                  alt={`${prop.host.first_name} ${prop.host.last_name}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                  loading="lazy"
                />
              ) : (
                <FaUserCircle size={40} className="text-muted" />
              )}
            </div>

            {/* Host name + profile link */}
            <div>
              <div style={{ fontSize: '12px', color: '#6c757d' }}>
                Listed by
              </div>
              <a
                href={`/users/${prop.host.id}`}
                onClick={(e) => e.stopPropagation()}
                style={{
                  fontWeight: '600',
                  color: '#0d6efd',
                  textDecoration: 'none',
                  fontSize: '15px',
                }}
              >
                {prop.host.first_name} {prop.host.last_name}
              </a>
            </div>
          </div>
        )}

        <div style={{
          fontSize: '24px',
          fontWeight: '700',
          color: '#0d6efd',
          marginBottom: '16px'
        }}>
          {formatRentalPrice(prop.price)}
        </div>

        {/* ========================= Booking Details ========================= */}
        {booking && (() => {
          const badge = getBookingStatus(booking.status);
          return (
            <div style={{
              borderTop: '1px solid #dee2e6',
              paddingTop: '16px',
              marginTop: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px' }}>
                <h4 style={{ margin: 0, color: '#212529' }}>Booking Details</h4>
                <span className={"badge " + badge.cls}>{badge.label}</span>
              </div>

              <div className="bg-light border rounded p-3">
                <div className="row g-3">
                  <div className="col-6 col-md-3">
                    <div style={{ fontSize: '12px', color: '#6c757d' }}>Check-in</div>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#212529' }}>{formatBookingDate(booking.check_in)}</div>
                  </div>
                  <div className="col-6 col-md-3">
                    <div style={{ fontSize: '12px', color: '#6c757d' }}>Check-out</div>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#212529' }}>{formatBookingDate(booking.check_out)}</div>
                  </div>
                  <div className="col-6 col-md-3">
                    <div style={{ fontSize: '12px', color: '#6c757d' }}>Nights</div>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#212529' }}>
                      {booking.nights} {booking.nights === 1 ? 'night' : 'nights'}
                    </div>
                  </div>
                  <div className="col-6 col-md-3">
                    <div style={{ fontSize: '12px', color: '#6c757d' }}>Nightly rate</div>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#212529' }}>{formatBookingMoney(booking.nightly_rate)}</div>
                  </div>
                </div>

                <div className="row g-2 mt-1 border-top pt-3">
                    <div className="col-4 text-secondary" style={{ fontSize: '13px' }}>Subtotal</div>
                    <div className="col-8 text-end" style={{ fontSize: '13px', fontWeight: '600', color: '#212529' }}>{formatBookingMoney(booking.subtotal)}</div>
                    <div className="col-4 text-secondary" style={{ fontSize: '13px', fontWeight: '600' }}>Total paid</div>
                  <div className="col-8 text-end" style={{ fontSize: '16px', fontWeight: '700', color: '#0d6efd' }}>{formatBookingMoney(booking.total_paid)}</div>
                </div>

                <div style={{ fontSize: '13px', color: '#6c757d', borderTop: '1px solid #dee2e6', paddingTop: '10px', marginTop: '10px' }}>
                  {booking.payment_reference && (
                    <div className="mb-1">
                      <strong style={{ color: '#212529' }}>Reference:</strong>{" "}
                      <span style={{ fontFamily: 'monospace' }}>Ref: {booking.payment_reference}</span>
                    </div>
                  )}
                  {booking.payment_method && (
                    <div className="mb-1">
                      <strong style={{ color: '#212529' }}>Paid via:</strong>{" "}
                      {String(booking.payment_method).replace(/_/g, ' ')}
                    </div>
                  )}
                  {booking.created_at && (
                    <div className="mb-1">
                      <strong style={{ color: '#212529' }}>Booked on:</strong>{" "}
                      {formatBookedAt(booking.created_at)}
                    </div>
                  )}
                  {booking.notes && (
                    <div>
                      <strong style={{ color: '#212529' }}>Note:</strong> {booking.notes}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        <div style={{
          borderTop: '1px solid #dee2e6',
          paddingTop: '16px'
        }}>
          <h4 style={{ marginBottom: '12px', color: '#212529' }}>Property Specifications</h4>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: '12px'
          }}>
            {getSpecs().map(function (spec, idx) {
              return (
                <div key={idx} style={{
                  backgroundColor: '#f8f9fa',
                  borderRadius: '8px',
                  padding: '12px'
                }}>
                  <div style={{ fontSize: '12px', color: '#6c757d', marginBottom: '4px' }}>
                    {spec.label}
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: '600', color: '#212529' }}>
                    {spec.value}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Amenities (rentals only) */}
        {renderAmenities()}

        {/* Video (all listing types) */}
        {prop.video_url && getYoutubeEmbedUrl(prop.video_url) && (
          <div
            style={{
              borderTop: "1px solid #dee2e6",
              paddingTop: "16px",
              marginTop: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "12px",
              }}
            >
              <h4 style={{ margin: 0, color: "#212529" }}>Video Tour</h4>
              <a
                href={prop.video_url}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: "13px",
                  color: "#0d6efd",
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
                onClick={(e) => e.stopPropagation()}
              >
                Watch on YouTube ↗
              </a>
            </div>
            <div
              style={{
                position: "relative",
                width: "100%",
                paddingBottom: "56.25%",
                height: 0,
                overflow: "hidden",
                borderRadius: "8px",
                backgroundColor: "#000",
              }}
            >
              <iframe
                src={getYoutubeEmbedUrl(prop.video_url)}
                title="Property Video Tour"
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: "100%",
                  border: "none",
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )}

        {/* Location Map (all listing types) */}
        {prop.latitude && prop.longitude && (
          <div
            style={{
              borderTop: "1px solid #dee2e6",
              paddingTop: "16px",
              marginTop: "16px",
            }}
          >
            <h4 style={{ marginBottom: "12px", color: "#212529" }}>Location</h4>

            {/* Show address only for sale + business rentals */}
            {!(prop.listing_type === "rent" && prop.rental_type === "personal") &&
              prop.address && (
                <p style={{ color: "#6c757d", marginBottom: "12px", fontSize: "14px" }}>
                  📍 {prop.address}
                </p>
              )}

            {/* Approximate note for personal rentals */}
            {prop.listing_type === "rent" && prop.rental_type === "personal" && (
              <div
                style={{
                  backgroundColor: "#fff3cd",
                  border: "1px solid #ffeaa7",
                  borderRadius: "6px",
                  padding: "10px 14px",
                  marginBottom: "12px",
                  fontSize: "13px",
                  color: "#856404",
                }}
              >
                🔒 <strong>Approximate location shown.</strong> Exact address will be revealed 24hrs before the start of booking date.
              </div>
            )}

            <PropertyMap
              latitude={prop.latitude}
              longitude={prop.longitude}
              listingType={prop.listing_type}
              rentalType={prop.rental_type}
              height="250px"
            />
          </div>
        )}

        <div style={{
          borderTop: '1px solid #dee2e6',
          paddingTop: '16px',
          marginTop: '16px'
        }}>
          <h4 style={{ marginBottom: '12px', color: '#212529' }}>Additional Information</h4>
          <div style={{ fontSize: '14px', color: '#6c757d' }}>
            <p><strong>Listed on:</strong> {prop.created_at ? new Date(prop.created_at).toLocaleDateString() : "N/A"}</p>
            <p><strong>Last updated:</strong> {prop.updated_at ? new Date(prop.updated_at).toLocaleDateString() : "N/A"}</p>
          </div>
        </div>

        <div style={{ marginTop: '24px', textAlign: 'right' }}>
          <button
            onClick={onClose}
            className="btn btn-secondary"
          >
            Close
          </button>
        </div>
      </div>

      {/* ========================= Lightbox ========================= */}
      {lightboxOpen && hasPhotos && (
        <PhotosLightbox
          photos={photos}
          currentIndex={currentPhotoIndex}
          onClose={() => setLightboxOpen(false)}
          onNavigate={(newIndex) => {
            const total = photos.length;
            const wrapped = ((newIndex % total) + total) % total;
            setCurrentPhotoIndex(wrapped);
          }}
        />
      )}

      {/* ========================= Reservation Modal ========================= */}
      {reservationOpen && isReservable() && (
        <RentalReservationModal
          property={prop}
          onClose={() => setReservationOpen(false)}
        />
      )}

      {/* ========================= Reviews Modal ========================= */}
      {reviewsOpen && (
        <ReviewsListModal
          open={reviewsOpen}
          onClose={() => setReviewsOpen(false)}
          targetType="listing"
          targetId={prop.id}
          title="Listing Reviews"
        />
      )}
    </div>
  )
}

export default PropertyCardDetails