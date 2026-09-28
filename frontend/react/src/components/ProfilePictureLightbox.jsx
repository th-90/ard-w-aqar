import { useEffect } from "react";
import { FaTimes } from "react-icons/fa";

function ProfilePictureLightbox({ imageUrl, userName, onClose }) {
  // =========================================
  // Keyboard handling: ESC to close
  // =========================================
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // =========================================
  // Body scroll lock
  // =========================================
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  if (!imageUrl) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.9)",
        zIndex: 10000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
      }}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        style={{
          position: "absolute",
          top: "20px",
          right: "20px",
          background: "rgba(255, 255, 255, 0.15)",
          border: "none",
          borderRadius: "50%",
          width: "44px",
          height: "44px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "white",
          cursor: "pointer",
          zIndex: 10001,
        }}
        aria-label="Close"
      >
        <FaTimes size={20} />
      </button>

      {/* Image container — stops propagation so clicking the image doesn't close */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "90vw",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "16px",
        }}
      >
        <img
          src={imageUrl}
          alt={userName || "Profile picture"}
          style={{
            maxWidth: "90vw",
            maxHeight: "80vh",
            objectFit: "contain",
            borderRadius: "8px",
            boxShadow: "0 8px 32px rgba(0, 0, 0, 0.4)",
            userSelect: "none",
          }}
        />

        {userName && (
          <div
            style={{
              color: "white",
              fontSize: "16px",
              fontWeight: "500",
              opacity: 0.9,
            }}
          >
            {userName}
          </div>
        )}
      </div>
    </div>
  );
}

export default ProfilePictureLightbox;