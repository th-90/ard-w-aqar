import { useState, useEffect, useCallback } from "react";
import { FaTimes, FaUserCircle, FaStar } from "react-icons/fa";
import Pagination from "./Pagination";
import EmptyState from "./EmptyState";
import { getListingRatings, getHostRatings } from "../services/ratingService";

const PER_PAGE = 10;

/**
 * ReviewsListModal
 *
 * Scrollable, paginated list of reviews for a listing OR a host.
 *
 * Behavior:
 * - Fetches on open and whenever page changes.
 * - Resets state when targetType / targetId changes.
 * - Uses the two PUBLIC endpoints via ratingService.
 *
 * SECURITY NOTES:
 * - Renders review text as TEXT, never via dangerouslySetInnerHTML.
 * - Renders rater name + avatar only (server already strips email/phone
 *   from the eager-loaded relation — do NOT try to render more).
 * - rater.profile_picture_url is server-issued (asset()); not user-controlled
 *   path, safe for <img src>.
 * - No auth token is sent for these endpoints — they're public, and the
 *   axiosClient interceptor will harmlessly attach the Bearer header if
 *   the user happens to be logged in. Server ignores it for public routes.
 *
 * Props:
 *   open        boolean         (required — mount when true)
 *   onClose     fn()            (required)
 *   targetType  "listing" | "host"  (required)
 *   targetId    number          (required)
 *   title       string          (optional, default "Reviews")
 */
function ReviewsListModal({
  open,
  onClose,
  targetType,
  targetId,
  title = "Reviews",
}) {
  const [ratings, setRatings] = useState([]);
  const [summary, setSummary] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // =========================================
  // Fetch page
  // =========================================
  const fetchPage = useCallback(
    async (page) => {
      if (!targetId) return;

      setLoading(true);
      setError("");

      try {
        const params = { page, per_page: PER_PAGE };

        const response =
          targetType === "host"
            ? await getHostRatings(targetId, params)
            : await getListingRatings(targetId, params);

        // Normalize defensive defaults — never trust the wire shape.
        setRatings(Array.isArray(response?.data) ? response.data : []);
        setSummary(response?.summary || null);
        setTotalPages(response?.meta?.last_page || 1);
      } catch (err) {
        console.error("Failed to load reviews:", err);
        setError(
          err.response?.data?.message ||
            "Could not load reviews. Please try again."
        );
        setRatings([]);
        setSummary(null);
        setTotalPages(1);
      } finally {
        setLoading(false);
      }
    },
    [targetType, targetId]
  );

  // =========================================
  // Reset when target changes, fetch on open
  // =========================================
  useEffect(() => {
    if (!open) return;

    // Reset pagination whenever target changes
    setCurrentPage(1);
    setRatings([]);
    setSummary(null);
    setError("");
  }, [open, targetType, targetId]);

  useEffect(() => {
    if (!open) return;
    fetchPage(currentPage);
  }, [open, currentPage, fetchPage]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;

    function handleKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  // =========================================
  // Format helpers
  // =========================================
  function formatDate(dateString) {
    if (!dateString) return "";
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "";
    }
  }

  function renderStars(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 1) return null;
    const safe = Math.min(5, Math.max(1, Math.round(n)));
    return (
      <span
        className="d-inline-flex align-items-center gap-1"
        role="img"
        aria-label={`${safe} out of 5 stars`}
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <FaStar
            key={i}
            size={12}
            color={i <= safe ? "#ffc107" : "#dee2e6"}
          />
        ))}
      </span>
    );
  }

  function getRaterLabel(rating) {
    const r = rating?.rater;
    if (!r) return "Anonymous";
    const name = [r.first_name, r.last_name].filter(Boolean).join(" ").trim();
    return name || "Anonymous";
  }

  // =========================================
  // Summary line
  // =========================================
  const totalRatings = summary?.total_ratings || 0;
  const avgForHeader =
    targetType === "host"
      ? summary?.avg_host_rating
      : summary?.avg_listing_rating;
  const formattedAvg =
    avgForHeader != null && Number.isFinite(Number(avgForHeader))
      ? Number(avgForHeader).toFixed(1)
      : null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
        padding: "20px",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "white",
          borderRadius: "12px",
          padding: "24px",
          width: "640px",
          maxWidth: "100%",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.25)",
        }}
      >
        {/* ========================= Header ========================= */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "16px",
            gap: "12px",
          }}
        >
          <div>
            <h3 style={{ margin: 0, color: "#212529" }}>{title}</h3>
            {formattedAvg && (
              <p
                style={{
                  margin: "4px 0 0",
                  color: "#6c757d",
                  fontSize: "14px",
                }}
              >
                <strong style={{ color: "#212529" }}>{formattedAvg}</strong>{" "}
                average · {totalRatings}{" "}
                {totalRatings === 1 ? "review" : "reviews"}
              </p>
            )}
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
            <FaTimes />
          </button>
        </div>

        {/* ========================= Body (scrollable) ========================= */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            marginRight: "-8px",
            paddingRight: "8px",
          }}
        >
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading...</span>
              </div>
              <p className="text-secondary mt-3 mb-0">Loading reviews...</p>
            </div>
          ) : error ? (
            <div className="alert alert-danger">{error}</div>
          ) : ratings.length === 0 ? (
            <EmptyState
              title="No reviews yet"
              message={
                targetType === "host"
                  ? "This host hasn't received any reviews yet."
                  : "This listing hasn't received any reviews yet."
              }
            />
          ) : (
            <ul className="list-unstyled mb-0">
              {ratings.map((rating) => (
                <li
                  key={rating.id}
                  style={{
                    borderBottom: "1px solid #e9ecef",
                    paddingBottom: "16px",
                    marginBottom: "16px",
                  }}
                >
                  {/* Row 1: avatar + name + date */}
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <div
                      style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        overflow: "hidden",
                        backgroundColor: "#f0f4f8",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {rating.rater?.profile_picture_url ? (
                        <img
                          src={rating.rater.profile_picture_url}
                          alt={getRaterLabel(rating)}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                      ) : (
                        <FaUserCircle size={36} className="text-muted" />
                      )}
                    </div>
                    <div className="flex-grow-1">
                      <div style={{ fontWeight: "600", fontSize: "14px" }}>
                        {getRaterLabel(rating)}
                      </div>
                      <div
                        className="d-flex align-items-center gap-2"
                        style={{ fontSize: "12px", color: "#6c757d" }}
                      >
                        {renderStars(rating.listing_rating)}
                        <span>{formatDate(rating.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: review text */}
                  {rating.review && (
                    <p
                      style={{
                        fontSize: "14px",
                        color: "#212529",
                        marginBottom: 0,
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                    >
                      {rating.review}
                    </p>
                  )}

                  {/* Row 3: host response (if any) */}
                  {rating.host_response && (
                    <div
                      style={{
                        marginTop: "10px",
                        marginLeft: "44px",
                        backgroundColor: "#f8f9fa",
                        borderLeft: "3px solid #0d6efd",
                        borderRadius: "6px",
                        padding: "10px 12px",
                        fontSize: "13px",
                        color: "#495057",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                    >
                      <div
                        style={{
                          fontWeight: "600",
                          color: "#0d6efd",
                          fontSize: "12px",
                          marginBottom: "4px",
                        }}
                      >
                        Host response
                      </div>
                      {rating.host_response}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* ========================= Footer (pagination) ========================= */}
        {!loading && !error && ratings.length > 0 && totalPages > 1 && (
          <div style={{ marginTop: "16px", borderTop: "1px solid #e9ecef", paddingTop: "8px" }}>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default ReviewsListModal;