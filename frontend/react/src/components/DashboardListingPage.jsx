import { useState, useEffect } from "react";
import PageHeader from "./PageHeader";
import SearchInput from "./SearchInput";
import FilterButtons from "./FilterButtons";
import PropertyCard from "./PropertyCard";
import EmptyState from "./EmptyState";
import Pagination from "./Pagination";

/**
 * DashboardListingPage — the host's "my listings" page
 * (page header + inline filters + property grid).
 *
 * Shared by /dashboard/sale, /dashboard/rent-personal and
 * /dashboard/rent-business. Every route difference is config.
 *
 * The caller (a thin page wrapper) owns the page's CSS import.
 */
function DashboardListingPage({
  fetchFn,
  filterParam,
  filters,
  title,
  description,
  noun,
  loadingText,
  emptyTitle,
  emptyMessage,
  searchPlaceholder = "Search by name, location, or type...",
  filterRowClass = "d-flex flex-column flex-md-row gap-3 mb-4",
}) {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [searchSubmit, setSearchSubmit] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const fetchProperties = async () => {
      setLoading(true);
      try {
        const params = { page: currentPage, per_page: 8 };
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (loading && properties.length === 0) {
    return (
      <section>
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3">{loadingText}</p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        badge="My Properties"
        title={title}
        description={description}
        total={total}
      />

      <div className={filterRowClass}>
        <FilterButtons
          currentFilter={filter}
          onFilterChange={setFilter}
          options={filters}
        />
        <div className="flex-grow-1">
          <SearchInput
            value={search}
            onSearch={setSearch}
            onSearchSubmit={handleSearchSubmit}
            placeholder={searchPlaceholder}
          />
        </div>
      </div>

      {properties.length === 0 ? (
        <EmptyState title={emptyTitle} message={emptyMessage} />
      ) : (
        <>
          <p className="text-center text-muted mb-3">
            Showing {properties.length} of {total} {noun}
          </p>
          <div className="property-grid">
            {properties.map((property) => (
              <PropertyCard key={property._key || property.id} property={property} />
            ))}
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}

      <hr className="my-5" />
    </section>
  );
}

export default DashboardListingPage;
