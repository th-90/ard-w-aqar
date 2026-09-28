import { useState, useEffect } from "react";
import { FaStar } from "react-icons/fa";
import RatingInput from "./RatingInput";
import { submitRating } from "../services/ratingService";

/**
 * RatingModal
 *
 * Thin modal wrapper around RatingInput. Owns the submission lifecycle.
 *
 * SECURITY NOTES:
 * - The payload sent to the server is built by RatingInput and whitelisted
 *   again by ratingService.submitRating — only { listing_rating, host_rating,
 *   review } crosses the wire.
 * - Never sends booking_id / rater_id / host_id / rateable_* — the server
 *   derives those from the route binding + auth()->id().
 * - Error messages are rendered as plain text (React escapes by default).
 * - The overlay click and Escape key are disabled while submitting to
 *   prevent accidental close during an in-flight request.
 *
 * Error mapping (from RatingController):
 *   403 → not your booking / not authenticated
 *   409 → booking already rated
 *   422 → booking not completed (shouldn't happen — parent gates on this)
 *   5xx → generic server error
 *
 * Props:
 *   booking      object  (required — needs { id, listing?.name })
 *   onClose      fn()    (required — cancel/escape/overlay)
 *   onSubmitted  fn()    (required — success)
 */
function RatingModal({ booking, onClose, onSubmitted }) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [alreadyRated, setAlreadyRated] = useState(false);

  const bookingId = booking?.id;
  const listingName = booking?.listing?.name || "this booking";

  // =========================================
  // Escape to close (disabled while submitting)
  // =========================================
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, submitting]);

  // =========================================
  // Submit handler — invoked by RatingInput
  // =========================================
  async function handleSubmit(payload) {
    if (!bookingId || submitting) return;

    setSubmitting(true);
    setErrorMessage("");
    setAlreadyRated(false);

    try {
      await submitRating(bookingId, payload);
      // Success — let parent decide what to do (toast, refetch, close).
      onSubmitted();
    } catch (err) {
      const status = err.response?.status;
      const serverMessage = err.response?.data?.message;

      if (status === 409) {
        setAlreadyRated(true);
        setErrorMessage(
          serverMessage || "This booking has already been rated."
        );
      } else if (status === 403) {
        setErrorMessage(
          serverMessage || "You are not authorized to rate this booking."
        );
      } else if (status === 422) {
        setErrorMessage(
          serverMessage ||
            "This booking cannot be rated at this time. Only completed bookings can be rated."
        );
      } else if (status === 401) {
        setErrorMessage("Your session has expired. Please log in again.");
      } else {
        setErrorMessage(
          serverMessage || "Could not submit your rating. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  // =========================================
  // Overlay click — only closes if not submitting
  // =========================================
  function handleOverlayClick() {
    if (submitting) return;
    onClose();
  }

  return (
    <div
      onClick={handleOverlayClick}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10002,
        padding: "20px",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Rate this booking"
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
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.25)",
        }}
      >
        {/* ---------- Header ---------- */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "8px",
          }}
        >
          <div className="d-flex align-items-center gap-2">
            <FaStar color="#ffc107" size={20} />
            <h3 style={{ margin: 0, color: "#212529" }}>Rate your stay</h3>
          </div>
          <button
            onClick={handleOverlayClick}
            disabled={submitting}
            style={{
              background: "none",
              border: "none",
              fontSize: "24px",
              cursor: submitting ? "not-allowed" : "pointer",
              color: submitting ? "#adb5bd" : "#6c757d",
              padding: 0,
              lineHeight: 1,
            }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <p
          style={{
            color: "#6c757d",
            fontSize: "13px",
            marginBottom: "20px",
          }}
        >
          {listingName}
        </p>

        {/* ---------- Already-rated state ---------- */}
        {alreadyRated ? (
          <>
            <div
              className="alert alert-warning"
              style={{ fontSize: "14px" }}
            >
              {errorMessage}
            </div>
            <div className="d-flex justify-content-end">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </>
        ) : (
          <RatingInput
            title="Rate your stay"
            submitting={submitting}
            errorMessage={errorMessage}
            onSubmit={handleSubmit}
            onCancel={onClose}
          />
        )}
      </div>
    </div>
  );
}

export default RatingModal;