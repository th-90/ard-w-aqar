import { FaStar } from "react-icons/fa";

/**
 * RatingDisplay
 *
 * Read-only rating display. Two variants:
 *   - "compact": single star + numeric + count  (for PropertyCard grid)
 *   - "full":    5 stars (partial fill) + numeric + count  (for details/profile)
 *
 * SECURITY NOTES:
 * - Pure presentational. Performs NO data fetching.
 * - Renders only text + SVG icons. No dangerouslySetInnerHTML.
 * - Clamps avgRating to [0, 5] defensively — never trust wire values.
 * - Null-safe: empty state shown when avgRating is null or totalRatings is 0.
 *
 * Props:
 *   avgRating    number | null
 *   totalRatings number
 *   variant      "compact" | "full"    (default "compact")
 *   size         "sm" | "md" | "lg"    (full variant only, default "md")
 *   showCount    boolean               (default true)
 *   showEmpty    boolean               (default true)
 *   onClick      fn()                  (optional)
 *   label        string                (optional a11y prefix, default "Rating")
 */
function RatingDisplay({
  avgRating,
  totalRatings = 0,
  variant = "compact",
  size = "md",
  showCount = true,
  showEmpty = true,
  onClick,
  label = "Rating",
}) {
  // ---------- Normalize inputs ----------
  const count = Number.isFinite(Number(totalRatings))
    ? Math.max(0, Number(totalRatings))
    : 0;

  const rawAvg = Number(avgRating);
  const hasRating =
    count > 0 && Number.isFinite(rawAvg) && rawAvg > 0;

  // Clamp defensively — never trust wire values.
  const safeAvg = hasRating ? Math.min(5, Math.max(0, rawAvg)) : 0;

  // ---------- Empty state ----------
  if (!hasRating) {
    if (!showEmpty) return null;

    const emptyStyle = {
      color: "#adb5bd",
      fontSize: variant === "compact" ? "13px" : "14px",
      cursor: onClick ? "pointer" : "default",
      userSelect: "none",
    };

    const emptyContent = (
      <span className="d-inline-flex align-items-center gap-1" style={emptyStyle}>
        <FaStar size={variant === "compact" ? 13 : 15} color="#dee2e6" />
        <span>No ratings yet</span>
      </span>
    );

    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          style={{
            background: "none",
            border: "none",
            padding: 0,
            textAlign: "left",
          }}
          aria-label="No ratings yet"
        >
          {emptyContent}
        </button>
      );
    }
    return emptyContent;
  }

  // ---------- Formatted display values ----------
  const formattedAvg = safeAvg.toFixed(1); // one decimal, e.g. "4.8"
  const ariaLabel = `${label}: ${formattedAvg} out of 5 stars, ${count} ${count === 1 ? "review" : "reviews"
    }`;

  // =========================================
  // COMPACT variant — single star + "4.8 (12)"
  // =========================================
  if (variant === "compact") {
    const compactContent = (
      <span
        className="d-inline-flex align-items-center gap-1"
        style={{ fontSize: "13px", lineHeight: 1 }}
        role="img"
        aria-label={ariaLabel}
      >
        <FaStar size={13} color="#ffc107" />
        <strong style={{ color: "#212529" }}>{formattedAvg}</strong>
        {showCount && (
          <span style={{ color: "#6c757d" }}>({count})</span>
        )}
      </span>
    );

    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          style={{
            background: "none",
            border: "none",
            padding: 0,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          {compactContent}
        </button>
      );
    }
    return compactContent;
  }

  // =========================================
  // FULL variant — 5 stars with partial fill + numeric + count
  // =========================================
  const starPx = size === "lg" ? 20 : size === "sm" ? 14 : 16;
  const pct = (safeAvg / 5) * 100;
  // Pixel width for the gold overlay — deterministic, avoids %-width
  // resolution against a fragile inline-block/absolute ancestor.
  const starRowWidth = starPx * 5 + 2 * 4; // 5 stars + 4 gaps of 2px
  const overlayWidth = (starRowWidth * pct) / 100;

  const fullContent = (
    <div
      className="d-inline-flex align-items-center gap-2 flex-wrap"
      role="img"
      aria-label={ariaLabel}
    >
      {/* Star row with partial-fill overlay */}
      <div
        style={{
          position: "relative",
          display: "inline-block",
          lineHeight: 1,
          whiteSpace: "nowrap",
        }}
      >
        {/* Gray base stars */}
        <div style={{ display: "inline-flex", gap: "2px" }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <FaStar key={i} size={starPx} color="#dee2e6" />
          ))}
        </div>

        {/* Gold overlay, clipped to pct width */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: `${overlayWidth}px`,
            overflow: "hidden",
            pointerEvents: "none",
            lineHeight: 0,
          }}
          aria-hidden="true"
        >
          <div style={{ display: "inline-flex", gap: "2px" }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <FaStar key={i} size={starPx} color="#ffc107" />
            ))}
          </div>
        </div>
      </div>

      {/* Numeric + count — sibling of the star row, inside the flex container */}
      <span style={{ fontSize: size === "lg" ? "18px" : "14px", lineHeight: 1 }}>
        <strong style={{ color: "#212529" }}>{formattedAvg}</strong>
        {showCount && (
          <span style={{ color: "#6c757d", marginLeft: "6px" }}>
            ({count} {count === 1 ? "review" : "reviews"})
          </span>
        )}
      </span>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={{
          background: "none",
          border: "none",
          padding: 0,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        {fullContent}
      </button>
    );
  }
  return fullContent;
}

export default RatingDisplay;