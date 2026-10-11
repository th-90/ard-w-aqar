import BookingsPage from "../components/BookingsPage";
import { getHostBookings } from "../services/bookingService";

// Host view — bookings received on listings the current user owns.
//
// DIFFERENCES FROM THE RENTER VIEW (handled inside BookingsPage):
//   - Uses getHostBookings() (GET /host-bookings)
//   - Renders a `renter` block per card (avatar + name + View profile)
//   - Shows BOTH total_paid AND host_payout
//   - NO rating CTA — hosts do not rate their renters
//
// SECURITY: the server scopes /host-bookings to auth()->user()->bookingsAsHost().
// The client passes no host_id. The `renter` block carries no email/phone.
function DashboardHostBookingsPage() {
  return (
    <BookingsPage
      variant="host"
      fetchFn={getHostBookings}
      title="Host Bookings"
      description="Manage reservations received on your listings."
      emptyMessage="When guests book your short-term rentals, their reservations will appear here."
      errorMessage="Could not load host bookings. Please try again."
      logLabel="host bookings"
    />
  );
}

export default DashboardHostBookingsPage;
