import { useState, useEffect } from "react"
import PageHeader from "../components/PageHeader"
import SearchInput from "../components/SearchInput"
import FilterButtons from "../components/FilterButtons"
import PropertyCard from "../components/PropertyCard"
import EmptyState from "../components/EmptyState"
import Pagination from "../components/Pagination"
import { getMySales } from "../services/saleService"
import "../assets/css/pages/DashboardSalePage.css"

function DashboardSalePage() {
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [searchSubmit, setSearchSubmit] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  var filterOptions = [
    { value: "all", label: "All" },
    { value: "Apartment", label: "Apartment" },
    { value: "Building", label: "Building" },
    { value: "Land", label: "Land" }
  ]

  useEffect(() => {
    const fetchProperties = async () => {
      setLoading(true)
      try {
        const params = {
          page: currentPage,
          per_page: 8
        }

        if (filter !== "all") {
          params.type = filter
        }

        if (searchSubmit.trim() !== "") {
          params.search = searchSubmit.trim()
        }

        const response = await getMySales(params)

        const propertiesData = response.data || []
        setProperties(propertiesData)
        setTotalPages(response.meta?.last_page || 1)
        setTotal(response.meta?.total || propertiesData.length)
      } catch (error) {
        console.error("Failed to fetch properties:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchProperties()
  }, [currentPage, filter, searchSubmit])

  useEffect(() => {
    setCurrentPage(1)
  }, [filter, searchSubmit])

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
          <p className="text-secondary mt-3">Loading properties...</p>
        </div>
      </section>
    )
  }

  return (
    <section>
      <PageHeader
        badge="My Properties"
        title="For Sale"
        description="Your properties listed for sale."
        total={total}
      />

      <div className="d-flex flex-column flex-md-row gap-3 mb-4 dashboard-filter-row">
        <FilterButtons
          currentFilter={filter}
          onFilterChange={setFilter}
          options={filterOptions}
        />

        <div className="flex-grow-1">
          <SearchInput
            value={search}
            onSearch={setSearch}
            onSearchSubmit={handleSearchSubmit}
          />
        </div>
      </div>

      {properties.length === 0 ? (
        <EmptyState title="No properties found" message="You haven't listed any properties for sale yet." />
      ) : (
        <>
          <p className="text-center text-muted mb-3">
            Showing {properties.length} of {total} properties
          </p>
          <div className="property-grid">
            {properties.map(function (property) {
              return <PropertyCard key={property.id} property={property} />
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

export default DashboardSalePage