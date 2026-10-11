import ListingPage from "../components/ListingPage"
import { getPersonalRentals } from "../services/rentService"
import { DURATION_FILTERS } from "../config/listingFilters"
import "../assets/css/pages/RentPage.css"

function RentPersonalPage(props) {
  return (
    <ListingPage
      {...props}
      fetchFn={getPersonalRentals}
      filterParam="rental_duration"
      filters={DURATION_FILTERS}
      heroTitle={<>Find Your Next <span>Personal Rental</span></>}
      heroSubtitle="Browse verified short-term and long-term personal stays across Jordan."
      noun="personal rentals"
      loadingText="Loading personal rentals..."
      emptyTitle="No personal rentals found"
    />
  )
}

export default RentPersonalPage
