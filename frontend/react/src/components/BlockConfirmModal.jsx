import { useState, useEffect } from "react";
import { FaBan } from "react-icons/fa";
import { blockUser } from "../services/chatService";

/**
 * BlockConfirmModal
 *
 * Confirms blocking a user, then calls the block endpoint. Blocking is
 * user-level and mutual in effect: neither party can message the other, and
 * the thread disappears from the blocker's inbox.
 *
 * Props:
 *   userId    number  (required)
 *   name      string  (required — display name for the confirmation copy)
 *   onClose   fn()    (required)
 *   onBlocked fn()    (required)
 */
function BlockConfirmModal({ userId, name, onClose, onBlocked }) {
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

  async function handleConfirm() {
    if (submitting) return;

    setSubmitting(true);
    setErrorMessage("");
    try {
      await blockUser(userId);
      onBlocked();
    } catch (err) {
      const status = err.response?.status;
      const serverMessage = err.response?.data?.message;

      if (status === 401) {
        setErrorMessage("Your session has expired. Please log in again.");
      } else if (status === 404) {
        setErrorMessage(
          serverMessage || "This user is no longer available to block."
        );
      } else {
        setErrorMessage(
          serverMessage || "Could not block this user. Please try again."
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
      aria-label={`Block ${name}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "white",
          borderRadius: "12px",
          padding: "24px",
          width: "440px",
          maxWidth: "100%",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.25)",
        }}
      >
        <div className="d-flex align-items-center gap-2 mb-3">
          <FaBan color="#dc3545" size={18} />
          <h3 style={{ margin: 0, color: "#212529" }}>Block {name}?</h3>
        </div>

        <p style={{ color: "#6c757d", fontSize: "14px" }}>
          You and {name} will no longer be able to message each other, and this
          conversation will be removed from your inbox. You can unblock them
          later.
        </p>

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
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? "Blocking..." : "Block"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default BlockConfirmModal;
