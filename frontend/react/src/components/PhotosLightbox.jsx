import { useEffect } from "react";
import { FaTimes, FaChevronLeft, FaChevronRight } from "react-icons/fa";

function PhotosLightbox({ photos, currentIndex, onClose, onNavigate }) {
  // =========================================
  // Keyboard handling: ESC, Left, Right
  // =========================================
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onNavigate(currentIndex - 1);
      if (e.key === "ArrowRight") onNavigate(currentIndex + 1);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, onClose, onNavigate]);

  // Prevent body scroll while open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  if (!photos || photos.length === 0) return null;

  const currentPhoto = photos[currentIndex];
  const hasMultiple = photos.length > 1;

  function goPrev(e) {
    e.stopPropagation();
    onNavigate(currentIndex - 1);
  }

  function goNext(e) {
    e.stopPropagation();
    onNavigate(currentIndex + 1);
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0, 0, 0, 0.92)",
        zIndex: 10000,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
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

      {/* Main image container */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          maxWidth: "90vw",
          maxHeight: "80vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* Left arrow */}
        {hasMultiple && (
          <button
            onClick={goPrev}
            style={{
              position: "absolute",
              left: "20px",
              top: "50%",
              transform: "translateY(-50%)",
              background: "rgba(255, 255, 255, 0.15)",
              border: "none",
              borderRadius: "50%",
              width: "52px",
              height: "52px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "white",
              cursor: "pointer",
              zIndex: 10001,
            }}
            aria-label="Previous"
          >
            <FaChevronLeft size={24} />
          </button>
        )}

        <img
          src={currentPhoto.url}
          alt={`Photo ${currentIndex + 1}`}
          style={{
            maxWidth: "90vw",
            maxHeight: "80vh",
            objectFit: "contain",
            borderRadius: "4px",
            userSelect: "none",
          }}
        />

        {/* Right arrow */}
        {hasMultiple && (
          <button
            onClick={goNext}
            style={{
              position: "absolute",
              right: "20px",
              top: "50%",
              transform: "translateY(-50%)",
              background: "rgba(255, 255, 255, 0.15)",
              border: "none",
              borderRadius: "50%",
              width: "52px",
              height: "52px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "white",
              cursor: "pointer",
              zIndex: 10001,
            }}
            aria-label="Next"
          >
            <FaChevronRight size={24} />
          </button>
        )}
      </div>

      {/* Counter */}
      {hasMultiple && (
        <div
          style={{
            color: "white",
            marginTop: "16px",
            fontSize: "14px",
            opacity: 0.8,
          }}
        >
          {currentIndex + 1} / {photos.length}
        </div>
      )}

      {/* Dot indicators */}
      {hasMultiple && photos.length <= 15 && (
        <div className="d-flex gap-2 mt-3">
          {photos.map((_, i) => (
            <button
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                onNavigate(i);
              }}
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                border: "none",
                padding: 0,
                backgroundColor: i === currentIndex ? "white" : "rgba(255, 255, 255, 0.35)",
                cursor: "pointer",
                transition: "background-color 0.2s",
              }}
              aria-label={`Go to photo ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default PhotosLightbox;