import DashboardListingPage from "../components/DashboardListingPage"
import { getMySales } from "../services/saleService"
import { SALE_FILTERS } from "../config/listingFilters"
import "../assets/css/pages/DashboardSalePage.css"

function DashboardSalePage() {
  return (
    <DashboardListingPage
      fetchFn={getMySales}
      filterParam="type"
      filters={SALE_FILTERS}
      title="For Sale"
      description="Your properties listed for sale."
      noun="properties"
      loadingText="Loading properties..."
      emptyTitle="No properties found"
      emptyMessage="You haven't listed any properties for sale yet."
      filterRowClass="d-flex flex-column flex-md-row gap-3 mb-4 dashboard-filter-row"
    />
  )
}

export default DashboardSalePage
