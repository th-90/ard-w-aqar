import { useState, useEffect, useCallback } from "react";
import {
  FaUserCircle,
  FaMapMarkerAlt,
  FaCalendarAlt,
  FaStar,
} from "react-icons/fa";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import Pagination from "../components/Pagination";
import RatingModal from "../components/RatingModal";
import { getMyBookings } from "../services/bookingService";
import PropertyCardDetails from "../components/PropertyCardDetails";

const PER_PAGE = 10;

// Client-side tabs. Server doesn't support ?status= yet (Phase C TODO).
const TABS = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

/**
 * MyBookingsPage
 *
 * Renter's bookings list with status tabs and rating CTA.
 *
 * SECURITY NOTES:
 * - All endpoints used here are auth-protected server-side. The renter
 *   can only see bookings where renter_id === auth()->id() (server-enforced).
 * - No user-supplied HTML is rendered. Listing names / locations are
 *   rendered as text.
 * - Rating submission goes through ratingService, which whitelists the
 *   payload to { listing_rating, host_rating, review } only.
 */
function DashboardBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Rating modal state: { open: boolean, booking: object | null }
  const [ratingModal, setRatingModal] = useState({
    open: false,
    booking: null,
  });

  // Listing details modal state — holds the listing object to display,
  // or null when closed. Reuses the shared PropertyCardDetails component.
  // `selectedBooking` pairs the booking's details onto the same pop-out.
  const [selectedListing, setSelectedListing] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);

  // Success toast (simple — replace with real toast system in P3)
  const [successMessage, setSuccessMessage] = useState("");

  // =========================================
  // Fetch bookings
  // =========================================
  const fetchBookings = useCallback(async (page) => {
    setLoading(true);
    setError("");
    try {
      const response = await getMyBookings({
        page,
        per_page: PER_PAGE,
      });
      setBookings(Array.isArray(response?.data) ? response.data : []);
      setTotalPages(response?.meta?.last_page || 1);
      setTotal(response?.meta?.total || 0);
    } catch (err) {
      console.error("Failed to load bookings:", err);
      setError(
        err.response?.data?.message ||
        "Could not load your bookings. Please try again."
      );
      setBookings([]);
      setTotalPages(1);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings(currentPage);
  }, [currentPage, fetchBookings]);

  // Reset to page 1 when tab changes
  useEffect(() => {
    setCurrentPage(1);
  }, [tab]);

  // =========================================
  // Derived: filtered bookings for the active tab
  // =========================================
  const filteredBookings = bookings.filter((b) => {
    if (tab === "all") return true;
    if (tab === "upcoming") {
      return b.status === "pending" || b.status === "confirmed";
    }
    if (tab === "completed") return b.status === "completed";
    if (tab === "cancelled") return b.status === "cancelled";
    return true;
  });

  // =========================================
  // Helpers
  // =========================================
  function formatDate(dateString) {
    if (!dateString) return "—";
    // dateString is "YYYY-MM-DD" — avoid `new Date(str)` (UTC parse).
    const parts = String(dateString).split("-");
    if (parts.length !== 3) return dateString;
    const [y, m, d] = parts.map((n) => parseInt(n, 10));
    if (!y || !m || !d) return dateString;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function formatMoney(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0 JOD";
    return n.toLocaleString("en-US", { minimumFractionDigits: 2 }) + " JOD";
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case "completed":
        return "bg-success";
      case "confirmed":
        return "bg-primary";
      case "pending":
        return "bg-warning text-dark";
      case "cancelled":
        return "bg-secondary";
      default:
        return "bg-secondary";
    }
  }

  function getStatusLabel(status) {
    if (!status) return "Unknown";
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  function isRatable(booking) {
    return booking.status === "completed";
  }

  function openRatingModal(booking) {
    setRatingModal({ open: true, booking });
  }

  function closeRatingModal() {
    setRatingModal({ open: false, booking: null });
  }

  function handleRatingSubmitted() {
    closeRatingModal();
    setSuccessMessage("Rating submitted successfully.");
    setTimeout(() => setSuccessMessage(""), 3500);
    // Refetch to reflect latest state (still no `rating` relation
    // on the list, but keeps the fetch path exercised end-to-end).
    fetchBookings(currentPage);
  }

  function handlePageChange(page) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================================
  // Render
  // =========================================
  return (
    <section className="my-bookings-page">
      <PageHeader
        badge="Bookings"
        title="My Bookings"
        description="Manage your reservations and leave reviews."
        total={total}
      />

      {successMessage && (
        <div className="alert alert-success">{successMessage}</div>
      )}

      {/* Tabs */}
      <div className="d-flex gap-2 flex-wrap mb-4">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            className={
              "btn btn-sm " +
              (tab === t.value ? "btn-primary" : "btn-outline-secondary")
            }
            onClick={() => setTab(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3 mb-0">Loading bookings...</p>
        </div>
      ) : error ? (
        <div className="alert alert-danger">{error}</div>
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title={
            tab === "all"
              ? "No bookings yet"
              : `No ${tab} bookings on this page`
          }
          message={
            tab === "all"
              ? "Browse short-term rentals and make your first reservation."
              : "Try a different tab, or check the next page."
          }
        />
      ) : (
        <>
          <ul className="list-unstyled mb-0">
            {filteredBookings.map((booking) => {
              const listing = booking.listing || {};
              return (
                <li
                  key={booking.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedListing(listing);
                    setSelectedBooking(booking);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedListing(listing);
                      setSelectedBooking(booking);
                    }
                  }}
                  className="card border-0 shadow-sm mb-3"
                  style={{
                    borderRadius: "12px",
                    cursor: "pointer",
                    transition: "transform 0.12s ease, box-shadow 0.12s ease",
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.transform = "scale(0.99)";
                  }}
                  onMouseUp={(e) => {
                    e.currentTarget.style.transform = "scale(1)";
                  }}
                >
                  <div className="card-body p-3 p-md-4">
                    <div className="d-flex flex-column flex-md-row gap-3">
                      {/* Listing thumbnail */}
                      <div
                        style={{
                          width: "120px",
                          height: "120px",
                          borderRadius: "10px",
                          overflow: "hidden",
                          backgroundColor: "#f0f4f8",
                          flexShrink: 0,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {listing.primary_photo_url ? (
                          <img
                            src={listing.primary_photo_url}
                            alt={listing.name || "Listing"}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        ) : (
                          <FaUserCircle size={48} className="text-muted" />
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-grow-1">
                        <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                          <div>
                            <h5 className="mb-1">
                              {listing.name || "Listing"}
                            </h5>
                            {listing.location && (
                              <div
                                className="text-secondary d-flex align-items-center gap-2"
                                style={{ fontSize: "13px" }}
                              >
                                <FaMapMarkerAlt />
                                {listing.location}
                              </div>
                            )}
                          </div>
                          <span
                            className={
                              "badge " + getStatusBadgeClass(booking.status)
                            }
                          >
                            {getStatusLabel(booking.status)}
                          </span>
                        </div>

                        <div
                          className="d-flex flex-column flex-md-row gap-2 gap-md-4 mt-2"
                          style={{ fontSize: "13px", color: "#495057" }}
                        >
                          <span className="d-flex align-items-center gap-2">
                            <FaCalendarAlt />
                            {formatDate(booking.check_in)} →{" "}
                            {formatDate(booking.check_out)}
                          </span>
                          <span>
                            <strong>{booking.nights}</strong>{" "}
                            {booking.nights === 1 ? "night" : "nights"}
                          </span>
                          <span>
                            Total:{" "}
                            <strong>{formatMoney(booking.total_paid)}</strong>
                          </span>
                        </div>

                        {/* Reference */}
                        {booking.payment_reference && (
                          <div
                            className="mt-2"
                            style={{
                              fontSize: "12px",
                              color: "#6c757d",
                              fontFamily: "monospace",
                            }}
                          >
                            Ref: {booking.payment_reference}
                          </div>
                        )}

                        {/* Actions */}
                        <div className="mt-3 d-flex gap-2 flex-wrap">
                          {isRatable(booking) && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                openRatingModal(booking);
                              }}
                            >
                              <FaStar className="me-1" />
                              Rate this stay
                            </button>
                          )}
                          {listing.id && (
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedListing(listing);
                                setSelectedBooking(booking);
                              }}
                            >
                              View listing
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}

      {/* ========================= Rating Modal ========================= */}
      {ratingModal.open && ratingModal.booking && (
        <RatingModal
          booking={ratingModal.booking}
          onClose={closeRatingModal}
          onSubmitted={handleRatingSubmitted}
        />
      )}

      {/* ========================= Listing Details Modal ========================= */}
      {selectedListing && (
        <PropertyCardDetails
          property={selectedListing}
          booking={selectedBooking}
          onClose={() => {
            setSelectedListing(null);
            setSelectedBooking(null);
          }}
        />
      )}
    </section>
  );
}

export default DashboardBookingsPage;