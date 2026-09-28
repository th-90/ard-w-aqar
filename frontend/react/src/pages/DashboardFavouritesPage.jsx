import { useState, useEffect } from "react";
import PageHeader from "../components/PageHeader";
import PropertyCard from "../components/PropertyCard";
import EmptyState from "../components/EmptyState";
import FilterButtons from "../components/FilterButtons";
import Pagination from "../components/Pagination";
import {
  getFavouritedProperties,
  toggleFavourite,
} from "../services/propertyFavourite";
import "../assets/css/pages/DashboardFavouritesPage.css";

function DashboardFavouritesPage({
  isAuthenticated,
  favouriteIds = { sale: [], rent_personal: [], rent_business: [] },
  onToggleFavourite,
}) {
  const [listingType, setListingType] = useState("all");
  const [propertyType, setPropertyType] = useState("all");
  const [duration, setDuration] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // pendingChanges: { "type:id": true|false }
  const [pendingChanges, setPendingChanges] = useState({});

  // Build a unique key for each property
  function getPropertyKey(property) {
    const type =
      property.listing_type === "rent"
        ? property.rental_type === "business"
          ? "rent_business"
          : "rent_personal"
        : "sale";
    return `${type}:${property.id}`;
  }

  // Merge real favouriteIds with pending changes to build the display state
  const previewFavouriteIds = (() => {
    const preview = {
      sale: [...(favouriteIds.sale || [])],
      rent_personal: [...(favouriteIds.rent_personal || [])],
      rent_business: [...(favouriteIds.rent_business || [])],
    };

    Object.entries(pendingChanges).forEach(([key, isFav]) => {
      const [type, idStr] = key.split(":");
      const id = parseInt(idStr, 10);

      if (isFav) {
        if (!preview[type].includes(id)) preview[type].push(id);
      } else {
        preview[type] = preview[type].filter((x) => x !== id);
      }
    });

    return preview;
  })();

  // Fetch favourites
  useEffect(() => {
    const fetchProperties = async () => {
      try {
        setLoading(true);
        const response = await getFavouritedProperties({
          page: currentPage,
          per_page: 12,
        });
        setProperties(response.data || []);
        setTotalPages(response.meta?.last_page || 1);
        setTotal(response.meta?.total || 0);
      } catch (error) {
        console.error("Failed to fetch favourites:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProperties();
  }, [currentPage]);

  // Client-side filters
  const filteredProperties = properties.filter((property) => {
    if (listingType !== "all" && property.listing_type !== listingType) {
      return false;
    }
    if (
      listingType === "sale" &&
      propertyType !== "all" &&
      property.type !== propertyType
    ) {
      return false;
    }
    if (
      listingType === "rent" &&
      duration !== "all" &&
      property.rental_duration !== duration
    ) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [listingType, propertyType, duration]);

  // Handle toggle from PropertyCard (skipApiCall mode)
  function handleLocalToggle(type, id, newState) {
    const key = `${type}:${id}`;

    // Determine what the "actual" (server) state is
    const actualIds = favouriteIds[type] || [];
    const actualState = actualIds.includes(id);

    setPendingChanges((prev) => {
      // If the new state equals the actual state, remove from pending (no change needed)
      if (newState === actualState) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: newState };
    });
  }

  // Save all pending changes
  async function handleSave() {
    setSaving(true);
    try {
      const entries = Object.entries(pendingChanges);

      for (const [key, isFav] of entries) {
        const [type, idStr] = key.split(":");
        const id = parseInt(idStr, 10);

        // Call toggle for each — since backend toggles, the current server state
        // determines whether this creates or removes the favourite
        await toggleFavourite(type, id);

        // Notify parent App so its global favouriteIds stays in sync
        if (onToggleFavourite) {
          onToggleFavourite(type, id, isFav);
        }
      }

      setPendingChanges({});
      setSuccessMessage("Favourites updated successfully!");
      setTimeout(() => setSuccessMessage(""), 3000);

      // Refetch to reflect the new state
      const response = await getFavouritedProperties({
        page: currentPage,
        per_page: 12,
      });
      setProperties(response.data || []);
      setTotalPages(response.meta?.last_page || 1);
      setTotal(response.meta?.total || 0);
    } catch (error) {
      console.error("Failed to save favourites:", error);
      alert("Failed to save changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  // Discard all pending changes
  function handleDiscard() {
    setPendingChanges({});
  }

  function handlePageChange(page) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const listingTypeOptions = [
    { value: "all", label: "All" },
    { value: "sale", label: "For Sale" },
    { value: "rent", label: "For Rent" },
  ];

  const propertyTypeOptions = [
    { value: "all", label: "All Types" },
    { value: "apartment", label: "Apartment" },
    { value: "building", label: "Building" },
    { value: "land", label: "Land" },
  ];

  const durationOptions = [
    { value: "all", label: "All Durations" },
    { value: "short_term", label: "Short Term" },
    { value: "long_term", label: "Long Term" },
  ];

  const hasPendingChanges = Object.keys(pendingChanges).length > 0;

  return (
    <section className="favourites-page">
      <PageHeader
        badge="Favourites"
        title="My Favourites"
        description="Properties you've saved for later."
        total={total}
      />

      {successMessage && (
        <div className="alert alert-success">{successMessage}</div>
      )}

      {/* Save bar - appears only when there are pending changes */}
      {hasPendingChanges && (
        <div
          className="alert alert-warning d-flex justify-content-between align-items-center"
          style={{ position: "sticky", top: "80px", zIndex: 100 }}
        >
          <span>
            You have {Object.keys(pendingChanges).length} unsaved change
            {Object.keys(pendingChanges).length > 1 ? "s" : ""}.
          </span>
          <div className="d-flex gap-2">
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleDiscard}
              disabled={saving}
            >
              Discard
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3">Loading favourites...</p>
        </div>
      ) : filteredProperties.length === 0 ? (
        <EmptyState
          title="No favourites yet"
          message="Browse properties and click the heart icon to save them."
        />
      ) : (
        <>
          <div className="mb-3">
            <FilterButtons
              currentFilter={listingType}
              onFilterChange={setListingType}
              options={listingTypeOptions}
            />
          </div>

          {listingType === "sale" && (
            <div className="mb-3">
              <FilterButtons
                currentFilter={propertyType}
                onFilterChange={setPropertyType}
                options={propertyTypeOptions}
              />
            </div>
          )}

          {listingType === "rent" && (
            <div className="mb-3">
              <FilterButtons
                currentFilter={duration}
                onFilterChange={setDuration}
                options={durationOptions}
              />
            </div>
          )}

          <div className="favourites-grid">
            {filteredProperties.map((property) => (
              <PropertyCard
                key={getPropertyKey(property)}
                property={property}
                isAuthenticated={isAuthenticated}
                favouriteIds={previewFavouriteIds}
                onToggleFavourite={handleLocalToggle}
                skipApiCall={true}
              />
            ))}
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </section>
  );
}

export default DashboardFavouritesPage;