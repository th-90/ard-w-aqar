import { useState, useEffect } from "react"
import PageHeader from "../components/PageHeader"
import SearchInput from "../components/SearchInput"
import FilterButtons from "../components/FilterButtons"
import PropertyCard from "../components/PropertyCard"
import EmptyState from "../components/EmptyState"
import Pagination from "../components/Pagination"
import { getMyBusinessRentals } from "../services/rentService"
import "../assets/css/pages/DashboardRentPage.css"

function DashboardRentBusinessPage() {
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [duration, setDuration] = useState("all")
  const [search, setSearch] = useState("")
  const [searchSubmit, setSearchSubmit] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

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
          per_page: 8
        }

        if (duration !== "all") {
          params.rental_duration = duration
        }

        if (searchSubmit.trim() !== "") {
          params.search = searchSubmit.trim()
        }

        const response = await getMyBusinessRentals(params)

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
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (loading && properties.length === 0) {
    return (
      <section>
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3">Loading business rentals...</p>
        </div>
      </section>
    )
  }

  return (
    <section>
      <PageHeader
        badge="My Properties"
        title="For Rent Business"
        description="Your business rental listings."
        total={total}
      />

      <div className="d-flex flex-column flex-md-row gap-3 mb-4">
        <FilterButtons
          currentFilter={duration}
          onFilterChange={setDuration}
          options={durationOptions}
        />
        <div className="flex-grow-1">
          <SearchInput
            value={search}
            onSearch={setSearch}
            onSearchSubmit={handleSearchSubmit}
            placeholder="Search by name or location..."
          />
        </div>
      </div>

      {properties.length === 0 ? (
        <EmptyState
          title="No business rentals found"
          message="You haven't listed any business rentals yet."
        />
      ) : (
        <>
          <p className="text-center text-muted mb-3">
            Showing {properties.length} of {total} business rentals
          </p>
          <div className="property-grid">
            {properties.map(function (property) {
              return (
                <PropertyCard
                  key={property._key || property.id}
                  property={property}
                />
              )
            })}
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
  )
}

export default DashboardRentBusinessPage