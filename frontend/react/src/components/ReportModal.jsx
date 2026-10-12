import { useState, useEffect } from "react";
import { FaFlag } from "react-icons/fa";
import { reportContent } from "../services/chatService";

/**
 * ReportModal
 *
 * Reports a conversation, message, or user. Owns the submission lifecycle.
 *
 * SECURITY NOTES:
 * - Only { reportable_type, reportable_id, reason, details } crosses the wire.
 *   The server derives reporter_id from the token and re-checks that the
 *   reporter is a participant (a non-participant gets a uniform 404).
 * - Error messages render as plain text (React escapes by default).
 * - Overlay click and Escape are disabled while submitting.
 *
 * Props:
 *   reportableType  "conversation" | "message" | "user"  (required)
 *   reportableId    number                               (required)
 *   onClose         fn()                                 (required)
 *   onSubmitted     fn()                                 (required)
 */
const REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "harassment", label: "Harassment or abuse" },
  { value: "fraud_or_scam", label: "Fraud or scam" },
  { value: "inappropriate_content", label: "Inappropriate content" },
  { value: "other", label: "Other" },
];

function ReportModal({ reportableType, reportableId, onClose, onSubmitted }) {
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, submitting]);

  const detailsRequired = reason === "other";
  const canSubmit =
    !submitting && (!detailsRequired || details.trim().length > 0);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setErrorMessage("");
    try {
      await reportContent(
        reportableType,
        reportableId,
        reason,
        details.trim() || undefined
      );
      onSubmitted();
    } catch (err) {
      const status = err.response?.status;
      const serverMessage = err.response?.data?.message;

      if (status === 401) {
        setErrorMessage("Your session has expired. Please log in again.");
      } else if (status === 404) {
        setErrorMessage(
          serverMessage || "This content is no longer available to report."
        );
      } else if (status === 429) {
        setErrorMessage("Too many reports. Please try again later.");
      } else {
        setErrorMessage(
          serverMessage || "Could not submit your report. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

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
      aria-label="Report content"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "white",
          borderRadius: "12px",
          padding: "24px",
          width: "480px",
          maxWidth: "100%",
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "8px",
          }}
        >
          <div className="d-flex align-items-center gap-2">
            <FaFlag color="#dc3545" size={18} />
            <h3 style={{ margin: 0, color: "#212529" }}>Report</h3>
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

        <p style={{ color: "#6c757d", fontSize: "13px", marginBottom: "20px" }}>
          Reports are reviewed by our moderation team. The other person is not
          told who reported them.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label htmlFor="report-reason" className="form-label">
              Reason
            </label>
            <select
              id="report-reason"
              className="form-select"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
            >
              {REASONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <label htmlFor="report-details" className="form-label">
              Details {detailsRequired ? "" : "(optional)"}
            </label>
            <textarea
              id="report-details"
              className="form-control"
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              disabled={submitting}
              placeholder="Tell us what happened..."
            />
          </div>

          {errorMessage && (
            <div className="alert alert-danger py-2" style={{ fontSize: "14px" }}>
              {errorMessage}
            </div>
          )}

          <div className="d-flex justify-content-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-danger" disabled={!canSubmit}>
              {submitting ? "Submitting..." : "Submit report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ReportModal;
