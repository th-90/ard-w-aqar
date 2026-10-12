import { useState, useRef } from "react";
import { FaTrash, FaRegStar } from "react-icons/fa";
import {
  PROPERTY_IMAGE_ACCEPT,
  validateImageFiles,
} from "../../services/imageValidation";

const MAX_PHOTOS = 15;

function StepPhotos({ initialPhotos, onBack, onSubmit, submitting }) {
  // Array of { file, previewUrl, isPrimary }
  const [photos, setPhotos] = useState(() => {
    if (initialPhotos && initialPhotos.length > 0) {
      return initialPhotos;
    }
    return [];
  });
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  async function handleFileSelect(event) {
    const files = Array.from(event.target.files);

    if (files.length === 0) return;
    if (fileInputRef.current) fileInputRef.current.value = "";

    const { validFiles, errors } = await validateImageFiles(files, "property");

    if (validFiles.length === 0) {
      setError(errors.join(" ") || "Please select a valid image.");
      return;
    }

    if (photos.length + validFiles.length > MAX_PHOTOS) {
      setError(`You can upload up to ${MAX_PHOTOS} photos. You already have ${photos.length}.`);
      return;
    }

    const newPhotos = validFiles.map((file, index) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      isPrimary: photos.length === 0 && index === 0,
    }));

    setPhotos((prev) => {
      const combined = [...prev, ...newPhotos];
      const primaryCount = combined.filter((p) => p.isPrimary).length;
      if (primaryCount === 0 && combined.length > 0) {
        combined[0].isPrimary = true;
      }

      return combined;
    });

    setError(errors.join(" "));
  }

  function setPrimary(index) {
    setPhotos((prev) =>
      prev.map((p, i) => ({ ...p, isPrimary: i === index }))
    );
  }

  function removePhoto(index) {
    setPhotos((prev) => {
      const next = prev.filter((_, i) => i !== index);

      // If the removed photo was primary, promote the first
      if (prev[index].isPrimary && next.length > 0) {
        next[0].isPrimary = true;
      }

      return next;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (photos.length === 0) {
      setError("Please add at least one photo.");
      return;
    }

    // Build payload for parent
    const primaryIndex = photos.findIndex((p) => p.isPrimary);
    const payload = {
      photos: photos.map((p) => p.file),
      primaryIndex: primaryIndex >= 0 ? primaryIndex : 0,
    };

    onSubmit(payload);
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* Upload area */}
      <div className="mb-3">
        <label className="form-label fw-semibold">
          Photos (max {MAX_PHOTOS})
        </label>

        <input
          ref={fileInputRef}
          type="file"
          className="form-control"
          accept={PROPERTY_IMAGE_ACCEPT}
          multiple
          onChange={handleFileSelect}
          disabled={photos.length >= MAX_PHOTOS}
        />

        <div className="form-text">
          JPG, PNG, WebP, HEIC, or HEIF. Max 5MB and 4000 × 4000 pixels. Files are also validated on the server.
        </div>
        <div className="form-text">
          Upload up to {MAX_PHOTOS} photos. Star one to set it as the display image.
          {photos.length > 0 && ` (${photos.length}/${MAX_PHOTOS} selected)`}
        </div>
      </div>

      {/* Error message */}
      {error && <div className="alert alert-danger py-2">{error}</div>}

      {/* Photo grid */}
      {photos.length > 0 && (
        <div className="row g-3 mb-4">
          {photos.map((photo, index) => (
            <div key={index} className="col-6 col-md-4 col-lg-3">
              <div
                className="position-relative"
                style={{
                  border: photo.isPrimary ? "3px solid #0d6efd" : "1px solid #dee2e6",
                  borderRadius: "8px",
                  overflow: "hidden",
                  aspectRatio: "1 / 1",
                  backgroundColor: "#f8f9fa",
                }}
              >
                <img
                  src={photo.previewUrl}
                  alt={`Photo ${index + 1}`}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                  loading="lazy"
                />

                {/* Primary badge */}
                {photo.isPrimary && (
                  <span
                    className="badge bg-primary position-absolute"
                    style={{ top: "6px", left: "6px", fontSize: "10px" }}
                  >
                    PRIMARY
                  </span>
                )}

                {/* Action buttons */}
                <div
                  className="position-absolute d-flex gap-1"
                  style={{ top: "6px", right: "6px" }}
                >
                  {!photo.isPrimary && (
                    <button
                      type="button"
                      className="btn btn-sm btn-light"
                      onClick={() => setPrimary(index)}
                      title="Set as display"
                      style={{ padding: "4px 6px" }}
                    >
                      <FaRegStar size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => removePhoto(index)}
                    title="Remove"
                    style={{ padding: "4px 6px" }}
                  >
                    <FaTrash size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Buttons */}
      <div className="d-flex gap-2 justify-content-between">
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={onBack}
          disabled={submitting}
        >
          ← Back
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting || photos.length === 0}
        >
          {submitting ? "Creating..." : "Create Listing"}
        </button>
      </div>
    </form>
  );
}

export default StepPhotos;