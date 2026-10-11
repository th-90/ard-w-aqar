import DashboardListingPage from "../components/DashboardListingPage"
import { getMyPersonalRentals } from "../services/rentService"
import { DURATION_FILTERS } from "../config/listingFilters"
import "../assets/css/pages/DashboardRentPage.css"

function DashboardRentPersonalPage() {
  return (
    <DashboardListingPage
      fetchFn={getMyPersonalRentals}
      filterParam="rental_duration"
      filters={DURATION_FILTERS}
      title="For Rent Personal"
      description="Your personal rental listings."
      noun="personal rentals"
      loadingText="Loading personal rentals..."
      emptyTitle="No personal rentals found"
      emptyMessage="You haven't listed any personal rentals yet."
      searchPlaceholder="Search by name or location..."
    />
  )
}

export default DashboardRentPersonalPage
