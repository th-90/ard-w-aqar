import axiosClient from "../api/axiosClient";

/**
 * Get blocked dates for a personal rental.
 */
export async function getAvailability(rentalId) {
  const response = await axiosClient.get(
    `/rent-personal/${rentalId}/availability`,
  );
  return response.data.data || [];
}

/**
 * Check if a date range is available for a listing.
 */
export async function checkAvailability(rentalId, checkIn, checkOut) {
  const response = await axiosClient.post("/bookings/check-availability", {
    rent_personal_id: rentalId,
    check_in: checkIn,
    check_out: checkOut,
  });
  return response.data;
}

/**
 * Create a booking (with mock payment).
 */
export async function createBooking(rentalId, checkIn, checkOut, notes = null) {
  const response = await axiosClient.post("/bookings", {
    rent_personal_id: rentalId,
    check_in: checkIn,
    check_out: checkOut,
    notes,
  });
  return response.data;
}

/**
 * Get all bookings for the current user (as a renter).
 */
export async function getMyBookings(params = {}) {
  const response = await axiosClient.get("/my-bookings", { params });
  return response.data;
}

/**
 * Get all bookings for the current user (as a host).
 *
 * Returns bookings received on listings this user owns. Each item
 * includes a minimal `renter` block (id, first_name, last_name,
 * profile_picture_url, country) — no email/phone (contact info is
 * gated behind the public profile page).
 *
 * Response shape: { data: [...], meta: { current_page, last_page,
 * per_page, total } } — identical to getMyBookings().
 */
export async function getHostBookings(params = {}) {
  const response = await axiosClient.get("/host-bookings", { params });
  return response.data;
}
