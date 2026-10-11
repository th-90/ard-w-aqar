import { useState, useEffect } from "react";
import PropertyCard from "./PropertyCard";
import FilterButtons from "./FilterButtons";
import SearchInput from "./SearchInput";
import EmptyState from "./EmptyState";
import Pagination from "./Pagination";

/**
 * ListingPage — the public browse page (hero + search + filtered grid).
 *
 * Shared by /listings (sale), /rent-personal and /rent-business. Every route
 * difference is config: the fetch call, the filter axis, and the copy.
 *
 * The caller (a thin page wrapper) owns the page's CSS import.
 */
function ListingPage({
  fetchFn,
  filterParam,
  filters,
  heroTitle,
  heroSubtitle,
  noun,
  loadingText,
  emptyTitle,
  searchPlaceholder = "Search by city, neighborhood, or property name...",
  isAuthenticated,
  favouriteIds = [],
  onToggleFavourite,
}) {
  const [properties, setProperties] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [searchSubmit, setSearchSubmit] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProperties = async () => {
      setLoading(true);
      try {
        const params = { page: currentPage, per_page: 12 };
        if (filter !== "all") params[filterParam] = filter;
        if (searchSubmit.trim() !== "") params.search = searchSubmit.trim();

        const response = await fetchFn(params);
        const propertiesData = response.data || [];
        setProperties(propertiesData);
        setTotalPages(response.meta?.last_page || 1);
        setTotal(response.meta?.total || propertiesData.length);
      } catch (error) {
        console.error(`Failed to fetch ${noun}:`, error);
      } finally {
        setLoading(false);
      }
    };

    fetchProperties();
  }, [currentPage, filter, searchSubmit, fetchFn, filterParam, noun]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, searchSubmit]);

  function handleSearchSubmit() {
    setSearchSubmit(search);
  }

  function handlePageChange(page) {
    setCurrentPage(page);
    const listingsSection = document.querySelector(".listings");
    if (listingsSection) {
      listingsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <>
      <div className="rent-hero mb-5">
        <h1>{heroTitle}</h1>
        <p>{heroSubtitle}</p>

        <div className="rent-hero-search">
          <div className="input-group">
            <SearchInput
              value={search}
              onSearch={setSearch}
              onSearchSubmit={handleSearchSubmit}
              placeholder={searchPlaceholder}
            />
          </div>
        </div>
      </div>

      <section className="listings py-5">
        <div className="mb-4 d-flex justify-content-center">
          <FilterButtons
            currentFilter={filter}
            onFilterChange={setFilter}
            options={filters}
          />
        </div>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="text-secondary mt-3">{loadingText}</p>
          </div>
        ) : properties.length === 0 ? (
          <div className="col-12">
            <EmptyState
              title={emptyTitle}
              message="Try changing your filters or search terms."
            />
          </div>
        ) : (
          <>
            <p className="text-center text-muted mb-3">
              Showing {properties.length} of {total} {noun}
            </p>
            <div className="row g-4">
              {properties.map((property) => (
                <div
                  className="col-xl-4 col-lg-6 col-md-6"
                  key={property._key || property.id}
                >
                  <PropertyCard
                    property={property}
                    isAuthenticated={isAuthenticated}
                    favouriteIds={favouriteIds}
                    onToggleFavourite={onToggleFavourite}
                  />
                </div>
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
    </>
  );
}

export default ListingPage;
