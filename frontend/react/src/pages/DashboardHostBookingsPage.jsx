import { useState, useEffect, useCallback } from "react";
import {
    FaUserCircle,
    FaMapMarkerAlt,
    FaCalendarAlt,
} from "react-icons/fa";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import Pagination from "../components/Pagination";
import { getHostBookings } from "../services/bookingService";
import PropertyCardDetails from "../components/PropertyCardDetails";

const PER_PAGE = 10;

// Client-side tabs — server does not support ?status= yet (Phase C TODO,
// same limitation as the renter view). Filtering happens on the current page.
const TABS = [
    { value: "all", label: "All" },
    { value: "upcoming", label: "Upcoming" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
];

/**
 * DashboardHostBookingsPage
 *
 * Host's bookings list — bookings received on listings this user owns.
 *
 * DIFFERENCES FROM DashboardBookingsPage (renter view):
 *   - Uses getHostBookings() (GET /host-bookings)
 *   - Renders a `renter` block per card (avatar + name + View profile)
 *   - Shows BOTH total_paid AND host_payout
 *   - NO rating CTA — hosts do not rate their renters
 *   - "View profile" → /users/:id (public profile page)
 *
 * SECURITY NOTES:
 *   - Server scopes /host-bookings to auth()->user()->bookingsAsHost().
 *     The client passes no host_id — the server derives it from the token.
 *   - The `renter` block is server-whitelisted. It contains NO email and
 *     NO phone_number. Do NOT try to render those fields here — they are
 *     intentionally absent. Contact info lives at /users/:id/profile.
 *   - No user-supplied HTML is rendered. Renter names, listing names, and
 *     locations are plain text — React escapes them by default.
 */
function DashboardHostBookingsPage() {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [tab, setTab] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);

    // Listing details modal — holds the listing object, or null when closed.
    const [selectedListing, setSelectedListing] = useState(null);

    // =========================================
    // Fetch host bookings
    // =========================================
    const fetchBookings = useCallback(async (page) => {
        setLoading(true);
        setError("");
        try {
            const response = await getHostBookings({
                page,
                per_page: PER_PAGE,
            });
            setBookings(Array.isArray(response?.data) ? response.data : []);
            setTotalPages(response?.meta?.last_page || 1);
            setTotal(response?.meta?.total || 0);
        } catch (err) {
            console.error("Failed to load host bookings:", err);
            setError(
                err.response?.data?.message ||
                "Could not load host bookings. Please try again."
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

    function handlePageChange(page) {
        setCurrentPage(page);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // =========================================
    // Render
    // =========================================
    return (
        <section className="host-bookings-page">
            <PageHeader
                badge="Bookings"
                title="Host Bookings"
                description="Manage reservations received on your listings."
                total={total}
            />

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
                            ? "When guests book your short-term rentals, their reservations will appear here."
                            : "Try a different tab, or check the next page."
                    }
                />
            ) : (
                <>
                    <ul className="list-unstyled mb-0">
                        {filteredBookings.map((booking) => {
                            const listing = booking.listing || {};
                            const renter = booking.renter || null;
                            return (
                                <li
                                    key={booking.id}
                                    className="card border-0 shadow-sm mb-3"
                                    style={{ borderRadius: "12px" }}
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

                                                {/* Renter block */}
                                                {renter && (
                                                    <div
                                                        className="d-flex align-items-center gap-2 mt-3 pb-2"
                                                        style={{ borderBottom: "1px solid #f1f3f5" }}
                                                    >
                                                        <div
                                                            style={{
                                                                width: "32px",
                                                                height: "32px",
                                                                borderRadius: "50%",
                                                                overflow: "hidden",
                                                                backgroundColor: "#f0f4f8",
                                                                display: "flex",
                                                                alignItems: "center",
                                                                justifyContent: "center",
                                                                flexShrink: 0,
                                                            }}
                                                        >
                                                            {renter.profile_picture_url ? (
                                                                <img
                                                                    src={renter.profile_picture_url}
                                                                    alt={`${renter.first_name} ${renter.last_name}`}
                                                                    style={{
                                                                        width: "100%",
                                                                        height: "100%",
                                                                        objectFit: "cover",
                                                                    }}
                                                                />
                                                            ) : (
                                                                <FaUserCircle
                                                                    size={32}
                                                                    className="text-muted"
                                                                />
                                                            )}
                                                        </div>
                                                        <div style={{ fontSize: "13px" }}>
                                                            <span style={{ color: "#6c757d" }}>
                                                                Booked by{" "}
                                                            </span>
                                                            <strong style={{ color: "#212529" }}>
                                                                {renter.first_name} {renter.last_name}
                                                            </strong>
                                                        </div>
                                                    </div>
                                                )}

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
                                                </div>

                                                {/* Money row: total_paid AND host_payout */}
                                                <div
                                                    className="d-flex flex-column flex-md-row gap-2 gap-md-4 mt-2"
                                                    style={{ fontSize: "13px", color: "#495057" }}
                                                >
                                                    <span>
                                                        Total:{" "}
                                                        <strong>{formatMoney(booking.total_paid)}</strong>
                                                    </span>
                                                    <span>
                                                        Your payout:{" "}
                                                        <strong style={{ color: "#198754" }}>
                                                            {formatMoney(booking.host_payout)}
                                                        </strong>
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

                                                {/* Actions: View listing + View profile (no rating CTA) */}
                                                <div className="mt-3 d-flex gap-2 flex-wrap">
                                                    {listing.id && (
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline-secondary btn-sm"
                                                            onClick={() => setSelectedListing(listing)}
                                                        >
                                                            View listing
                                                        </button>
                                                    )}
                                                    {renter && Number.isInteger(Number(renter.id)) && (
                                                        <a
                                                            href={`/users/${Number(renter.id)}`}
                                                            className="btn btn-outline-primary btn-sm"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            View profile
                                                        </a>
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

            {/* ========================= Listing Details Modal ========================= */}
            {selectedListing && (
                <PropertyCardDetails
                    property={selectedListing}
                    onClose={() => setSelectedListing(null)}
                />
            )}
        </section>
    );
}

export default DashboardHostBookingsPage; 1