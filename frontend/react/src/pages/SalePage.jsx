import ListingPage from "../components/ListingPage"
import { getSales } from "../services/saleService"
import { SALE_FILTERS } from "../config/listingFilters"
import "../assets/css/pages/SalePage.css"

function SalePage(props) {
  return (
    <ListingPage
      {...props}
      fetchFn={getSales}
      filterParam="type"
      filters={SALE_FILTERS}
      heroTitle={<>Properties <span>For Sale</span></>}
      heroSubtitle="Browse verified listings across Jordan. Find your next property today."
      noun="properties"
      loadingText="Loading properties..."
      emptyTitle="No properties found"
    />
  )
}

export default SalePage
