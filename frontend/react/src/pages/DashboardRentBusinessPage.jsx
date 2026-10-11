import DashboardListingPage from "../components/DashboardListingPage"
import { getMyBusinessRentals } from "../services/rentService"
import { DURATION_FILTERS } from "../config/listingFilters"
import "../assets/css/pages/DashboardRentPage.css"

function DashboardRentBusinessPage() {
  return (
    <DashboardListingPage
      fetchFn={getMyBusinessRentals}
      filterParam="rental_duration"
      filters={DURATION_FILTERS}
      title="For Rent Business"
      description="Your business rental listings."
      noun="business rentals"
      loadingText="Loading business rentals..."
      emptyTitle="No business rentals found"
      emptyMessage="You haven't listed any business rentals yet."
      searchPlaceholder="Search by name or location..."
    />
  )
}

export default DashboardRentBusinessPage
