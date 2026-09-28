import { useState, useEffect } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { FaCheck } from "react-icons/fa";
import { getAvailability, checkAvailability, createBooking } from "../services/bookingService";

function RentalReservationModal({ property, onClose }) {
    const prop = property || {};

    // =========================================
    // Step management: "dates" | "payment" | "success"
    // =========================================
    const [step, setStep] = useState("dates");

    // =========================================
    // Dates state
    // =========================================
    const [checkIn, setCheckIn] = useState(null);
    const [checkOut, setCheckOut] = useState(null);
    const [blockedDates, setBlockedDates] = useState([]);
    const [loadingAvailability, setLoadingAvailability] = useState(true);

    // =========================================
    // Submission state
    // =========================================
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [booking, setBooking] = useState(null);

    // =========================================
    // Load availability on mount
    // =========================================
    useEffect(() => {
        async function load() {
            try {
                const data = await getAvailability(prop.id);
                setBlockedDates(data);
            } catch (err) {
                console.error("Failed to load availability:", err);
            } finally {
                setLoadingAvailability(false);
            }
        }
        load();
    }, [prop.id]);

    // =========================================
    // Compute which dates should be blocked in the picker
    // =========================================
    function isDateBlocked(date) {
        // Block today and any past dates
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (date < today) return true;

        // Block dates that fall within an existing booking range
        // Booking range: check_in <= date < check_out (checkout day is free)
        for (const booking of blockedDates) {
            const start = new Date(booking.check_in);
            const end = new Date(booking.check_out);
            start.setHours(0, 0, 0, 0);
            end.setHours(0, 0, 0, 0);
            if (date >= start && date < end) return true;
        }

        return false;
    }

    // =========================================
    // Compute price breakdown
    // =========================================
    const nights =
        checkIn && checkOut
            ? Math.round((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24))
            : 0;

    const nightlyRate = parseFloat(prop.price) || 0;
    const subtotal = nights * nightlyRate;

    // =========================================
    // Handle availability recheck
    // =========================================
    async function handleProceedToConfirmation() {
        if (!checkIn || !checkOut) {
            setError("Please select both check-in and check-out dates.");
            return;
        }
        if (nights < 1) {
            setError("Minimum stay is 1 night.");
            return;
        }

        setError("");
        setSubmitting(true);

        try {
            const formatDate = (date) => {
                if (!date) return null;
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, "0");
                const d = String(date.getDate()).padStart(2, "0");
                return `${y}-${m}-${d}`;
            };

            // Re-check availability before proceeding
            const result = await checkAvailability(
                prop.id,
                formatDate(checkIn),
                formatDate(checkOut)
            );

            if (!result.available) {
                setError(
                    "These dates are no longer available. Please pick a different range."
                );
                setSubmitting(false);
                return;
            }

            setStep("payment");
        } catch (err) {
            console.error("Availability check failed:", err);
            setError(
                err.response?.data?.message ||
                "Could not verify availability. Please try again."
            );
        } finally {
            setSubmitting(false);
        }
    }

    // =========================================
    // Create the demo reservation
    // =========================================
    async function handlePay(event) {
        event.preventDefault();

        setError("");
        setSubmitting(true);

        try {
            const formatDate = (date) => {
                if (!date) return null;
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, "0");
                const d = String(date.getDate()).padStart(2, "0");
                return `${y}-${m}-${d}`;
            };

            const response = await createBooking(
                prop.id,
                formatDate(checkIn),
                formatDate(checkOut)
            );

            setBooking(response.data);
            setStep("success");
        } catch (err) {
            console.error("Booking failed:", err);
            setError(
                err.response?.data?.message ||
                "Booking failed. Please try again."
            );
        } finally {
            setSubmitting(false);
        }
    }

    // =========================================
    // Format helper
    // =========================================
    function formatPrice(amount) {
        return Number(amount).toLocaleString() + " JOD";
    }

    return (
        <div
            onClick={onClose}
            style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0, 0, 0, 0.6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 10001,
                padding: "20px",
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    backgroundColor: "white",
                    borderRadius: "12px",
                    padding: "24px",
                    width: "520px",
                    maxWidth: "100%",
                    maxHeight: "90vh",
                    overflowY: "auto",
                    boxShadow: "0 4px 24px rgba(0, 0, 0, 0.25)",
                }}
            >
                {/* ========================= Header ========================= */}
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: "20px",
                    }}
                >
                    <div>
                        <h3 style={{ margin: 0, color: "#212529" }}>
                            {step === "dates" && "Reserve This Property"}
                            {step === "payment" && "Confirm Demo Booking"}
                            {step === "success" && "Booking Confirmed"}
                        </h3>
                        <p
                            style={{
                                margin: "4px 0 0",
                                color: "#6c757d",
                                fontSize: "14px",
                            }}
                        >
                            {prop.name || "Property"}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        style={{
                            background: "none",
                            border: "none",
                            fontSize: "24px",
                            cursor: "pointer",
                            color: "#6c757d",
                            padding: 0,
                            lineHeight: 1,
                        }}
                        aria-label="Close"
                    >
                        ×
                    </button>
                </div>

                {/* ========================= Step: Dates ========================= */}
                {step === "dates" && (
                    <>
                        {/* Listing summary */}
                        <div
                            style={{
                                backgroundColor: "#f8f9fa",
                                borderRadius: "8px",
                                padding: "12px",
                                marginBottom: "20px",
                                fontSize: "14px",
                                color: "#6c757d",
                            }}
                        >
                            📍 {prop.location || "Location not specified"} ·{" "}
                            <strong style={{ color: "#0d6efd" }}>
                                {formatPrice(nightlyRate)} / night
                            </strong>
                        </div>

                        {loadingAvailability ? (
                            <div className="text-center py-4">
                                <div className="spinner-border text-primary" role="status">
                                    <span className="visually-hidden">Loading...</span>
                                </div>
                                <p className="text-secondary mt-2 mb-0">
                                    Loading availability...
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Date pickers */}
                                <div className="mb-3">
                                    <label className="form-label">Check-in Date</label>
                                    <DatePicker
                                        selected={checkIn}
                                        onChange={(date) => {
                                            setCheckIn(date);
                                            // Clear checkOut if it's before or equal
                                            if (checkOut && date >= checkOut) setCheckOut(null);
                                        }}
                                        filterDate={(date) => !isDateBlocked(date)}
                                        minDate={new Date()}
                                        placeholderText="Select check-in date"
                                        className="form-control"
                                        dateFormat="MMM d, yyyy"
                                        wrapperClassName="d-block w-100"
                                    />
                                </div>

                                <div className="mb-3">
                                    <label className="form-label">Check-out Date</label>
                                    <DatePicker
                                        selected={checkOut}
                                        onChange={(date) => setCheckOut(date)}
                                        filterDate={(date) => {
                                            if (isDateBlocked(date)) return false;
                                            if (checkIn && date <= checkIn) return false;
                                            return true;
                                        }}
                                        minDate={checkIn ? new Date(checkIn.getTime() + 86400000) : new Date()}
                                        placeholderText="Select check-out date"
                                        className="form-control"
                                        dateFormat="MMM d, yyyy"
                                        disabled={!checkIn}
                                        wrapperClassName="d-block w-100"
                                    />
                                </div>

                                {/* Blocked dates notice */}
                                {blockedDates.length > 0 && (
                                    <div
                                        className="alert alert-info py-2 mb-3"
                                        style={{ fontSize: "13px" }}
                                    >
                                        ℹ️ Some dates are already booked. Booked dates cannot be
                                        selected.
                                    </div>
                                )}

                                {/* Price breakdown */}
                                {nights > 0 && (
                                    <div
                                        style={{
                                            backgroundColor: "#f0f7ff",
                                            border: "1px solid #cfe2ff",
                                            borderRadius: "8px",
                                            padding: "16px",
                                            marginBottom: "20px",
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                marginBottom: "8px",
                                                fontSize: "14px",
                                            }}
                                        >
                                            <span>
                                                {formatPrice(nightlyRate)} × {nights}{" "}
                                                {nights === 1 ? "night" : "nights"}
                                            </span>
                                            <strong>{formatPrice(subtotal)}</strong>
                                        </div>
                                        <div
                                            style={{
                                                borderTop: "1px solid #cfe2ff",
                                                paddingTop: "8px",
                                                display: "flex",
                                                justifyContent: "space-between",
                                                fontSize: "16px",
                                                fontWeight: "700",
                                                color: "#0d6efd",
                                            }}
                                        >
                                            <span>Total</span>
                                            <span>{formatPrice(subtotal)}</span>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {error && <div className="alert alert-danger">{error}</div>}

                        {/* Actions */}
                        <div className="d-flex gap-2 justify-content-end">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleProceedToConfirmation}
                                disabled={!checkIn || !checkOut || nights < 1 || submitting}
                            >
                                {submitting ? "Checking..." : "Review demo booking →"}
                            </button>
                        </div>
                    </>
                )}

                {/* ========================= Step: Payment ========================= */}
                {step === "payment" && (
                    <form onSubmit={handlePay}>
                        {/* Live Demo badge */}
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                backgroundColor: "#fff3cd",
                                border: "1px solid #ffeaa7",
                                borderRadius: "8px",
                                padding: "10px 14px",
                                marginBottom: "20px",
                                fontSize: "13px",
                                color: "#856404",
                            }}
                        >
                            <span>
                                ⚠️ <strong>Demo booking only.</strong> No payment is collected or processed.
                            </span>
                        </div>

                        {/* Booking summary */}
                        <div
                            style={{
                                backgroundColor: "#f8f9fa",
                                borderRadius: "8px",
                                padding: "12px 16px",
                                marginBottom: "20px",
                                fontSize: "14px",
                            }}
                        >
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#6c757d" }}>
                                    {checkIn?.toLocaleDateString()} → {checkOut?.toLocaleDateString()}
                                </span>
                                <strong>{nights} nights</strong>
                            </div>
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginTop: "6px",
                                    fontSize: "16px",
                                    fontWeight: "700",
                                    color: "#0d6efd",
                                }}
                            >
                                <span>Total</span>
                                <span>{formatPrice(subtotal)}</span>
                            </div>
                        </div>

                        <div
                            role="note"
                            style={{
                                padding: "14px 16px",
                                borderRadius: "8px",
                                border: "1px solid #dee2e6",
                                backgroundColor: "#f8f9fa",
                                marginBottom: "20px",
                            }}
                        >
                            <strong>No payment details required</strong>
                            <p
                                style={{
                                    margin: "6px 0 0",
                                    color: "#6c757d",
                                    fontSize: "13px",
                                }}
                            >
                                This flow creates a demo reservation only. Do not enter card details.
                            </p>
                        </div>

                        {error && <div className="alert alert-danger">{error}</div>}

                        {/* Actions */}
                        <div className="d-flex gap-2 justify-content-between">
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={() => setStep("dates")}
                                disabled={submitting}
                            >
                                ← Back
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={submitting}
                            >
                                {submitting ? "Creating..." : "Confirm demo booking"}
                            </button>
                        </div>
                    </form>
                )}

                {/* ========================= Step: Success ========================= */}
                {step === "success" && booking && (
                    <>
                        <div
                            style={{
                                textAlign: "center",
                                padding: "20px 0",
                            }}
                        >
                            <div
                                style={{
                                    width: "64px",
                                    height: "64px",
                                    borderRadius: "50%",
                                    backgroundColor: "#198754",
                                    color: "white",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    margin: "0 auto 16px",
                                }}
                            >
                                <FaCheck size={32} />
                            </div>
                            <h4 style={{ color: "#198754" }}>Demo Booking Confirmed</h4>
                            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
                                Your demo reservation was created. No payment was collected or processed.
                            </p>
                        </div>

                        <div
                            style={{
                                backgroundColor: "#f8f9fa",
                                borderRadius: "8px",
                                padding: "16px",
                                marginBottom: "20px",
                                fontSize: "14px",
                            }}
                        >
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginBottom: "8px",
                                }}
                            >
                                <span style={{ color: "#6c757d" }}>Booking Reference</span>
                                <strong style={{ fontFamily: "monospace" }}>
                                    {booking.payment_reference}
                                </strong>
                            </div>
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginBottom: "8px",
                                }}
                            >
                                <span style={{ color: "#6c757d" }}>Check-in</span>
                                <strong>{new Date(booking.check_in).toLocaleDateString()}</strong>
                            </div>
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginBottom: "8px",
                                }}
                            >
                                <span style={{ color: "#6c757d" }}>Check-out</span>
                                <strong>{new Date(booking.check_out).toLocaleDateString()}</strong>
                            </div>
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginBottom: "8px",
                                }}
                            >
                                <span style={{ color: "#6c757d" }}>Nights</span>
                                <strong>{booking.nights}</strong>
                            </div>
                            <div
                                style={{
                                    borderTop: "1px solid #dee2e6",
                                    paddingTop: "8px",
                                    marginTop: "8px",
                                    display: "flex",
                                    justifyContent: "space-between",
                                    fontSize: "16px",
                                    fontWeight: "700",
                                    color: "#0d6efd",
                                }}
                            >
                                <span>Demo total</span>
                                <span>{formatPrice(booking.total_paid)}</span>
                            </div>
                        </div>

                        <div className="d-flex justify-content-end">
                            <button className="btn btn-primary" onClick={onClose}>
                                Done
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

export default RentalReservationModal;