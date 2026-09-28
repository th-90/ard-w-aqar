import { useState } from "react";
import { FaStar } from "react-icons/fa";

const MIN_REVIEW_LENGTH = 10;
const MAX_REVIEW_LENGTH = 2000;

/**
 * RatingInput
 *
 * Reusable star-rating + review input.
 *
 * SECURITY NOTES:
 * - Emits ONLY { listing_rating, host_rating, review }.
 * - Never sends booking_id / rater_id / host_id / rateable_* — the server
 *   derives those from the route binding + auth()->id().
 * - Review is trimmed before submission and length-checked client-side
 *   (server re-validates via StoreRatingRequest).
 * - Rendered as text, never as HTML.
 *
 * TODO (not yet enforced server-side — do NOT promise in UI copy):
 *   - "Ratings cannot be changed after 24 hours" edit window.
 *     Add enforcement in RatingController@update + destroy, then surface
 *     the rule in this component's copy.
 *
 * Props:
 *   initialValues  { listing_rating, host_rating, review }  (optional)
 *   submitting     boolean                                   (parent-controlled)
 *   errorMessage   string                                    (server error, optional)
 *   title          string                                    (optional)
 *   onSubmit       fn(payload)                               (required)
 *   onCancel       fn()                                      (optional)
 */
function RatingInput({
  initialValues = { listing_rating: 0, host_rating: 0, review: "" },
  submitting = false,
  errorMessage = "",
  title = "Rate this booking",
  onSubmit,
  onCancel,
}) {
  const [listingRating, setListingRating] = useState(
    Number(initialValues.listing_rating) || 0
  );
  const [hostRating, setHostRating] = useState(
    Number(initialValues.host_rating) || 0
  );
  const [review, setReview] = useState(initialValues.review || "");
  const [hoveredListing, setHoveredListing] = useState(0);
  const [hoveredHost, setHoveredHost] = useState(0);
  const [localError, setLocalError] = useState("");

  const trimmedReview = review.trim();
  const reviewLength = trimmedReview.length;

  const hasRating = listingRating >= 1 && listingRating <= 5;
  const hasHostRating = hostRating >= 1 && hostRating <= 5;

  // Review is optional, but if provided it must be within bounds.
  const hasReview = reviewLength > 0;
  const reviewTooShort = hasReview && reviewLength < MIN_REVIEW_LENGTH;
  const reviewTooLong = reviewLength > MAX_REVIEW_LENGTH;

  const canSubmit =
    hasRating &&
    hasHostRating &&
    !reviewTooShort &&
    !reviewTooLong &&
    !submitting;

  function handleSubmit(e) {
    e.preventDefault();
    setLocalError("");

    if (!hasRating) {
      setLocalError("Please select a listing rating (1–5 stars).");
      return;
    }
    if (!hasHostRating) {
      setLocalError("Please select a host rating (1–5 stars).");
      return;
    }
    if (reviewTooShort) {
      setLocalError(
        `Review must be at least ${MIN_REVIEW_LENGTH} characters (or left empty).`
      );
      return;
    }
    if (reviewTooLong) {
      setLocalError(`Review must be at most ${MAX_REVIEW_LENGTH} characters.`);
      return;
    }

    // Emit ONLY the safe fields. Server derives everything else.
    onSubmit({
      listing_rating: listingRating,
      host_rating: hostRating,
      review: trimmedReview.length > 0 ? trimmedReview : null,
    });
  }

  function renderStars(value, hovered, onSelect, onHover, onLeave, label) {
    return (
      <div
        role="radiogroup"
        aria-label={label}
        className="d-flex align-items-center gap-1"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= (hovered || value);
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} star${star > 1 ? "s" : ""}`}
              onClick={() => onSelect(star)}
              onMouseEnter={() => onHover(star)}
              onMouseLeave={onLeave}
              onFocus={() => onHover(star)}
              onBlur={onLeave}
              disabled={submitting}
              style={{
                background: "none",
                border: "none",
                padding: "2px",
                cursor: submitting ? "not-allowed" : "pointer",
                lineHeight: 1,
              }}
            >
              <FaStar
                size={26}
                color={active ? "#ffc107" : "#dee2e6"}
              />
            </button>
          );
        })}
        <span
          className="ms-2 text-secondary"
          style={{ fontSize: "13px", minWidth: "28px" }}
        >
          {value > 0 ? `${value}/5` : "—"}
        </span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onClick={(e) => e.stopPropagation()}
      noValidate
    >
      <h4 style={{ marginBottom: "4px", color: "#212529" }}>{title}</h4>
      <p style={{ color: "#6c757d", fontSize: "13px", marginBottom: "20px" }}>
        Your review helps other renters.
      </p>

      {/* ---------- Listing rating ---------- */}
      <div className="mb-3">
        <label className="form-label fw-semibold">
          Listing rating <span className="text-danger">*</span>
        </label>
        {renderStars(
          listingRating,
          hoveredListing,
          setListingRating,
          setHoveredListing,
          () => setHoveredListing(0),
          "Listing rating"
        )}
      </div>

      {/* ---------- Host rating ---------- */}
      <div className="mb-3">
        <label className="form-label fw-semibold">
          Host rating <span className="text-danger">*</span>
        </label>
        {renderStars(
          hostRating,
          hoveredHost,
          setHostRating,
          setHoveredHost,
          () => setHoveredHost(0),
          "Host rating"
        )}
      </div>

      {/* ---------- Review ---------- */}
      <div className="mb-3">
        <label htmlFor="rating-review" className="form-label fw-semibold">
          Review <span className="text-secondary fw-normal">(optional)</span>
        </label>
        <textarea
          id="rating-review"
          className="form-control"
          rows={4}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder={`Share details about your stay (${MIN_REVIEW_LENGTH}–${MAX_REVIEW_LENGTH} characters)`}
          maxLength={MAX_REVIEW_LENGTH}
          disabled={submitting}
        />
        <div className="d-flex justify-content-between mt-1">
          <small
            className={
              reviewTooShort || reviewTooLong ? "text-danger" : "text-secondary"
            }
          >
            {reviewTooShort
              ? `At least ${MIN_REVIEW_LENGTH} characters required`
              : reviewTooLong
              ? `Maximum ${MAX_REVIEW_LENGTH} characters`
              : " "}
          </small>
          <small className="text-secondary">
            {reviewLength}/{MAX_REVIEW_LENGTH}
          </small>
        </div>
      </div>

      {/* ---------- Errors ---------- */}
      {(localError || errorMessage) && (
        <div className="alert alert-danger py-2 mb-3" style={{ fontSize: "14px" }}>
          {localError || errorMessage}
        </div>
      )}

      {/* ---------- Actions ---------- */}
      <div className="d-flex gap-2 justify-content-end">
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!canSubmit}
        >
          {submitting ? "Submitting..." : "Submit Rating"}
        </button>
      </div>
    </form>
  );
}

export default RatingInput;