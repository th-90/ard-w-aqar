import { useState, useEffect } from "react"
import PropertyCard from "../components/PropertyCard"
import FilterButtons from "../components/FilterButtons"
import SearchInput from "../components/SearchInput"
import EmptyState from "../components/EmptyState"
import Pagination from "../components/Pagination"
import { getBusinessRentals } from "../services/rentService"
import "../assets/css/pages/RentPage.css"

function RentBusinessPage({ isAuthenticated, favouriteIds = [], onToggleFavourite }) {
  const [properties, setProperties] = useState([])
  const [duration, setDuration] = useState("all")
  const [search, setSearch] = useState("")
  const [searchSubmit, setSearchSubmit] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  const durationOptions = [
    { value: "all", label: "All Durations" },
    { value: "short_term", label: "Short Term" },
    { value: "long_term", label: "Long Term" }
  ]

  useEffect(() => {
    const fetchProperties = async () => {
      setLoading(true)
      try {
        const params = {
          page: currentPage,
          per_page: 12
        }

        if (duration !== "all") {
          params.rental_duration = duration
        }

        if (searchSubmit.trim() !== "") {
          params.search = searchSubmit.trim()
        }

        const response = await getBusinessRentals(params)

        const propertiesData = response.data || []
        setProperties(propertiesData)
        setTotalPages(response.meta?.last_page || 1)
        setTotal(response.meta?.total || propertiesData.length)
      } catch (error) {
        console.error("Failed to fetch business rentals:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchProperties()
  }, [currentPage, duration, searchSubmit])

  useEffect(() => {
    setCurrentPage(1)
  }, [duration, searchSubmit])

  function handleSearchSubmit() {
    setSearchSubmit(search)
  }

  function handlePageChange(page) {
    setCurrentPage(page)
    const listingsSection = document.querySelector(".listings");
    if (listingsSection) {
      listingsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <>
      <div className="rent-hero mb-5">
        <h1>
          Find Your Next <span>Business Space</span>
        </h1>
        <p>
          Browse verified offices and pop-up spaces for your business across Jordan.
        </p>

        <div className="rent-hero-search">
          <div className="input-group">
            <SearchInput
              value={search}
              onSearch={setSearch}
              onSearchSubmit={handleSearchSubmit}
              placeholder="Search by city, neighborhood, or property name..."
            />
          </div>
        </div>
      </div>

      <section className="listings py-5">
        <div className="mb-4 d-flex justify-content-center">
          <FilterButtons
            currentFilter={duration}
            onFilterChange={setDuration}
            options={durationOptions}
          />
        </div>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="text-secondary mt-3">Loading business rentals...</p>
          </div>
        ) : properties.length === 0 ? (
          <div className="col-12">
            <EmptyState
              title="No business rentals found"
              message="Try changing your filters or search terms."
            />
          </div>
        ) : (
          <>
            <p className="text-center text-muted mb-3">
              Showing {properties.length} of {total} business rentals
            </p>
            <div className="row g-4">
              {properties.map(property => (
                <div className="col-xl-4 col-lg-6 col-md-6" key={property._key || property.id}>
                  <PropertyCard property={property} isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={onToggleFavourite} />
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
  )
}

export default RentBusinessPage