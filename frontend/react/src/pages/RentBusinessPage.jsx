import ListingPage from "../components/ListingPage"
import { getBusinessRentals } from "../services/rentService"
import { DURATION_FILTERS } from "../config/listingFilters"
import "../assets/css/pages/RentPage.css"

function RentBusinessPage(props) {
  return (
    <ListingPage
      {...props}
      fetchFn={getBusinessRentals}
      filterParam="rental_duration"
      filters={DURATION_FILTERS}
      heroTitle={<>Find Your Next <span>Business Space</span></>}
      heroSubtitle="Browse verified offices and pop-up spaces for your business across Jordan."
      noun="business rentals"
      loadingText="Loading business rentals..."
      emptyTitle="No business rentals found"
    />
  )
}

export default RentBusinessPage
