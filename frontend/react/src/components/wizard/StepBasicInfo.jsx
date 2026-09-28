import { useState, useEffect } from "react";

function StepBasicInfo({ initialData, onNext, onCancel, onTypeChange }) {

  // Pre-fill from initialData if the user came back to this step
  const initial = initialData || {};

  const [category, setCategory] = useState(initial.listing_type || "sale");
  const [rentalType, setRentalType] = useState(initial.rental_type || "personal");
  const [rentalDuration, setRentalDuration] = useState(initial.rental_duration || "long_term");

  // Notify the parent wizard whenever the listing type changes
  useEffect(() => {
    if (onTypeChange) {
      let derivedType = "sale";
      if (category === "rent") {
        derivedType = rentalType === "business" ? "rent-business" : "rent-personal";
      }
      onTypeChange(derivedType);
    }
  }, [category, rentalType, onTypeChange]);

  const [name, setName] = useState(initial.name || "");
  const [location, setLocation] = useState(initial.location || "");
  const [price, setPrice] = useState(initial.price || "");
  const [area, setArea] = useState(initial.area || "");

  const [propertyType, setPropertyType] = useState(initial.type || "apartment");
  const [bedrooms, setBedrooms] = useState(initial.bedrooms || "");
  const [bathrooms, setBathrooms] = useState(initial.bathrooms || "");
  const [floors, setFloors] = useState(initial.floors || "");
  const [apartments, setApartments] = useState(initial.apartments || "");
  const [roommates, setRoommates] = useState(initial.roommates || "");

  const [videoUrl, setVideoUrl] = useState(initial.video_url || "");

  function handleNext(event) {
    event.preventDefault();

    const data = {
      listing_type: category,
      name,
      location,
      price,
      area,
      video_url: videoUrl || null,
    };

    if (category === "sale") {
      data.type = propertyType.toLowerCase();
      data.bedrooms = bedrooms;
      data.bathrooms = bathrooms;
      data.floors = floors;
      data.apartments = apartments;
    }

    if (category === "rent") {
      data.rental_type = rentalType;
      data.rental_duration = rentalDuration;
      data.type = "apartment";
      data.bedrooms = bedrooms;
      data.bathrooms = bathrooms;
      data.roommates = roommates;
      // Note: amenities will come from the next step for rentals
      // Legacy single-select "amenities" is being replaced
    }

    onNext(data);
  }

  return (
    <form onSubmit={handleNext}>
      {/* ========================= Category ========================= */}
      <div className="mb-3">
        <label className="form-label">Category</label>
        <select
          className="form-select"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          required
        >
          <option value="sale">For Sale</option>
          <option value="rent">For Rent</option>
        </select>
      </div>

      {/* ========================= Rental Type ========================= */}
      {category === "rent" && (
        <div className="mb-3">
          <label className="form-label">Rental Type</label>
          <select
            className="form-select"
            value={rentalType}
            onChange={(event) => setRentalType(event.target.value)}
            required
          >
            <option value="personal">Personal (B&B/Farm)</option>
            <option value="business">Business (Office/Pop-up)</option>
          </select>
        </div>
      )}

      {/* ========================= Rental Duration ========================= */}
      {category === "rent" && (
        <div className="mb-3">
          <label className="form-label">Rental Duration</label>
          <select
            className="form-select"
            value={rentalDuration}
            onChange={(event) => setRentalDuration(event.target.value)}
            required
          >
            <option value="short_term">Short Term</option>
            <option value="long_term">Long Term</option>
          </select>
        </div>
      )}

      {/* ========================= Name + Location ========================= */}
      <div className="row">
        <div className="col-md-6 mb-3">
          <label className="form-label">Name</label>
          <input
            type="text"
            className="form-control"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>
        <div className="col-md-6 mb-3">
          <label className="form-label">Location</label>
          <input
            type="text"
            className="form-control"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            required
          />
        </div>
      </div>

      {/* ========================= Price + Property Type ========================= */}
      <div className="row">
        <div className="col-md-6 mb-3">
          <label className="form-label">Price</label>
          <input
            type="number"
            className="form-control"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
          />
        </div>
        {category === "sale" && (
          <div className="col-md-6 mb-3">
            <label className="form-label">Property Type</label>
            <select
              className="form-select"
              value={propertyType}
              onChange={(event) => setPropertyType(event.target.value)}
              required
            >
              <option value="apartment">Apartment</option>
              <option value="building">Building</option>
              <option value="land">Land</option>
            </select>
          </div>
        )}
      </div>

      {/* ========================= SALE: Type-specific fields ========================= */}
      {category === "sale" && (
        <>
          {propertyType === "apartment" && (
            <div className="row">
              <div className="col-md-4 mb-3">
                <label className="form-label">Area (m²)</label>
                <input
                  type="number"
                  className="form-control"
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  required
                />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Bedrooms</label>
                <input
                  type="number"
                  className="form-control"
                  value={bedrooms}
                  onChange={(event) => setBedrooms(event.target.value)}
                />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Bathrooms</label>
                <input
                  type="number"
                  className="form-control"
                  value={bathrooms}
                  onChange={(event) => setBathrooms(event.target.value)}
                />
              </div>
            </div>
          )}

          {propertyType === "building" && (
            <div className="row">
              <div className="col-md-4 mb-3">
                <label className="form-label">Area (m²)</label>
                <input
                  type="number"
                  className="form-control"
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  required
                />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Floors</label>
                <input
                  type="number"
                  className="form-control"
                  value={floors}
                  onChange={(event) => setFloors(event.target.value)}
                />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Apartments</label>
                <input
                  type="number"
                  className="form-control"
                  value={apartments}
                  onChange={(event) => setApartments(event.target.value)}
                />
              </div>
            </div>
          )}

          {propertyType === "land" && (
            <div className="row">
              <div className="col-md-4 mb-3">
                <label className="form-label">Area (m²)</label>
                <input
                  type="number"
                  className="form-control"
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  required
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* ========================= RENT: Fields ========================= */}
      {category === "rent" && (
        <>
          <div className="row">
            <div className="col-md-4 mb-3">
              <label className="form-label">Area (m²)</label>
              <input
                type="number"
                className="form-control"
                value={area}
                onChange={(event) => setArea(event.target.value)}
                required
              />
            </div>
            <div className="col-md-4 mb-3">
              <label className="form-label">Bedrooms</label>
              <input
                type="number"
                className="form-control"
                value={bedrooms}
                onChange={(event) => setBedrooms(event.target.value)}
              />
            </div>
            <div className="col-md-4 mb-3">
              <label className="form-label">Bathrooms</label>
              <input
                type="number"
                className="form-control"
                value={bathrooms}
                onChange={(event) => setBathrooms(event.target.value)}
              />
            </div>
          </div>

          <div className="row">
            <div className="col-md-6 mb-3">
              <label className="form-label">Roommates</label>
              <input
                type="number"
                className="form-control"
                value={roommates}
                onChange={(event) => setRoommates(event.target.value)}
              />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label">YouTube Video URL (optional)</label>
              <input
                type="url"
                className="form-control"
                value={videoUrl}
                onChange={(event) => setVideoUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
              />
              <div className="form-text small">
                Only YouTube links are supported
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================= Sale: Video URL ========================= */}
      {category === "sale" && (
        <div className="mb-3">
          <label className="form-label">YouTube Video URL (optional)</label>
          <input
            type="url"
            className="form-control"
            value={videoUrl}
            onChange={(event) => setVideoUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
          />
          <div className="form-text small">
            Only YouTube links are supported
          </div>
        </div>
      )}

      {/* ========================= Buttons ========================= */}
      <div className="d-flex gap-2 justify-content-end">
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary">
          Next →
        </button>
      </div>
    </form>
  );
}

export default StepBasicInfo;