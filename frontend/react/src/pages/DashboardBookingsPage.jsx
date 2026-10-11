import BookingsPage from "../components/BookingsPage";
import { getMyBookings } from "../services/bookingService";

// Renter view — bookings the current user made. See BookingsPage for the
// shared implementation and the security notes.
function DashboardBookingsPage() {
  return (
    <BookingsPage
      variant="renter"
      fetchFn={getMyBookings}
      title="My Bookings"
      description="Manage your reservations and leave reviews."
      emptyMessage="Browse short-term rentals and make your first reservation."
      errorMessage="Could not load your bookings. Please try again."
      logLabel="bookings"
    />
  );
}

export default DashboardBookingsPage;
