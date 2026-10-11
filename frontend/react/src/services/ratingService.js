import axiosClient from "../api/axiosClient";

/**
 * Rating service.
 *
 * READ functions (public, no auth):
 *   - getListingRatings(listingId, params)
 *   - getHostRatings(userId, params)
 *
 * WRITE functions (auth:api + throttle:300,1):
 *   - submitRating(bookingId, payload)
 *
 * SECURITY NOTES:
 * - Write payloads contain ONLY { listing_rating, host_rating, review }.
 *   The server derives booking_id (route), rater_id (auth()->id()),
 *   host_id, and rateable_* from the booking. Never send those from here.
 * - Read endpoints are public; the axiosClient interceptor will attach a
 *   Bearer token if the user is logged in, which the server harmlessly
 *   ignores on public routes.
 * - Rater fields returned by the server are limited to
 *   { id, first_name, last_name, profile_picture_url } — no email/phone.
 */

// =========================================
// READ (public)
// =========================================

/**
 * Get paginated ratings for a listing (public).
 *
 * @param {number} listingId
 * @param {{ page?: number, per_page?: number }} params
 * @returns {Promise<{ data: Array, summary: Object, meta: Object }>}
 */
export async function getListingRatings(listingId, params = {}) {
  const response = await axiosClient.get(
    `/rent-personal/${listingId}/ratings`,
    { params }
  );
  return response.data;
}

/**
 * Get paginated ratings for a host (public).
 *
 * @param {number} userId
 * @param {{ page?: number, per_page?: number }} params
 * @returns {Promise<{ data: Array, summary: Object, meta: Object }>}
 */
export async function getHostRatings(userId, params = {}) {
  const response = await axiosClient.get(`/users/${userId}/ratings`, {
    params,
  });
  return response.data;
}

// =========================================
// WRITE (auth required)
// =========================================

/**
 * Submit a rating for a completed booking.
 *
 * POST /bookings/{bookingId}/rating
 *
 * Server rules (422/403/409 as appropriate):
 * - Booking must belong to auth user as renter (403)
 * - Booking status must be 'completed' (422)
 * - Booking must not already be rated (409)
 *
 * @param {number} bookingId
 * @param {{ listing_rating: number, host_rating: number, review?: string|null }} payload
 * @returns {Promise<{ message: string, data: Object }>}
 */
export async function submitRating(bookingId, payload) {
  // Defensive shape — only whitelisted fields leave the client.
  const body = {
    listing_rating: payload?.listing_rating,
    host_rating: payload?.host_rating,
    review: payload?.review ?? null,
  };
  const response = await axiosClient.post(
    `/bookings/${bookingId}/rating`,
    body
  );
  return response.data;
}
