import { useState, useEffect, useCallback } from "react";
import PageHeader from "./PageHeader";
import EmptyState from "./EmptyState";
import Pagination from "./Pagination";
import RatingModal from "./RatingModal";
import BookingCard from "./BookingCard";
import PropertyCardDetails from "./PropertyCardDetails";

const PER_PAGE = 10;

// Client-side tabs. Server doesn't support ?status= yet (Phase C TODO).
const TABS = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

/**
 * BookingsPage
 *
 * Shared bookings list, driven by `variant`.
 *
 *   variant="renter" → getMyBookings(); clickable cards; rating CTA + modal.
 *   variant="host"   → getHostBookings(); renter block; payout; profile link.
 *
 * SECURITY NOTES:
 * - Both endpoints are auth-protected server-side. The renter sees only their
 *   own bookings (renter_id === auth()->id()); the host sees only bookings on
 *   listings they own (bookingsAsHost()). The client passes no owner id — the
 *   server derives it from the token.
 * - No user-supplied HTML is rendered. Listing names, locations and renter
 *   names render as plain text (React escapes by default).
 * - The `renter` block is server-whitelisted and carries no email/phone.
 *   Do not render those fields here.
 */
function BookingsPage({
  variant,
  fetchFn,
  title,
  description,
  emptyMessage,
  errorMessage,
  logLabel,
}) {
  const isRenterView = variant === "renter";

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Rating modal (renter only): { open, booking }
  const [ratingModal, setRatingModal] = useState({ open: false, booking: null });

  // Listing details modal — holds the listing to display, or null when closed.
  const [selectedListing, setSelectedListing] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);

  // Success toast (simple — replace with real toast system in P3)
  const [successMessage, setSuccessMessage] = useState("");

  const fetchBookings = useCallback(
    async (page) => {
      setLoading(true);
      setError("");
      try {
        const response = await fetchFn({ page, per_page: PER_PAGE });
        setBookings(Array.isArray(response?.data) ? response.data : []);
        setTotalPages(response?.meta?.last_page || 1);
        setTotal(response?.meta?.total || 0);
      } catch (err) {
        console.error(`Failed to load ${logLabel}:`, err);
        setError(err.response?.data?.message || errorMessage);
        setBookings([]);
        setTotalPages(1);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    [fetchFn, logLabel, errorMessage]
  );

  useEffect(() => {
    fetchBookings(currentPage);
  }, [currentPage, fetchBookings]);

  // Reset to page 1 when tab changes
  useEffect(() => {
    setCurrentPage(1);
  }, [tab]);

  const filteredBookings = bookings.filter((b) => {
    if (tab === "all") return true;
    if (tab === "upcoming") return b.status === "pending" || b.status === "confirmed";
    if (tab === "completed") return b.status === "completed";
    if (tab === "cancelled") return b.status === "cancelled";
    return true;
  });

  function openListing(listing, booking) {
    setSelectedListing(listing);
    setSelectedBooking(booking || null);
  }

  function closeListing() {
    setSelectedListing(null);
    setSelectedBooking(null);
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
    fetchBookings(currentPage);
  }

  function handlePageChange(page) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <section className={isRenterView ? "my-bookings-page" : "host-bookings-page"}>
      <PageHeader
        badge="Bookings"
        title={title}
        description={description}
        total={total}
      />

      {successMessage && <div className="alert alert-success">{successMessage}</div>}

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
          title={tab === "all" ? "No bookings yet" : `No ${tab} bookings on this page`}
          message={
            tab === "all"
              ? emptyMessage
              : "Try a different tab, or check the next page."
          }
        />
      ) : (
        <>
          <ul className="list-unstyled mb-0">
            {filteredBookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                variant={variant}
                onOpen={openListing}
                onRate={openRatingModal}
              />
            ))}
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

      {/* Rating modal (renter only) */}
      {isRenterView && ratingModal.open && ratingModal.booking && (
        <RatingModal
          booking={ratingModal.booking}
          onClose={closeRatingModal}
          onSubmitted={handleRatingSubmitted}
        />
      )}

      {/* Listing details modal */}
      {selectedListing && (
        <PropertyCardDetails
          property={selectedListing}
          booking={selectedBooking}
          onClose={closeListing}
        />
      )}
    </section>
  );
}

export default BookingsPage;
