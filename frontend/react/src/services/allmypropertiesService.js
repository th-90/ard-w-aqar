import axiosClient from "../api/axiosClient";

/**
 * Fetch all properties owned by the current user
 * (sales + personal rentals + business rentals), paginated.
 *
 * @param {object} params - { page, per_page }
 */
export async function getAllMyProperties(params = {}) {
  const response = await axiosClient.get("/all-my-properties", { params });
  return response.data;
}