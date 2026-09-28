import axiosClient from "../api/axiosClient";

/**
 * Get all favourite IDs grouped by type.
 * Returns: { sale: [...], rent_personal: [...], rent_business: [...] }
 */
export async function getFavourites() {
  const response = await axiosClient.get("/favourites");
  return response.data.data || { sale: [], rent_personal: [], rent_business: [] };
}

/**
 * Get all favourited items (mixed types), paginated.
 */
export async function getFavouritedProperties(params = {}) {
  const response = await axiosClient.get("/favourited-properties", { params });
  return response.data;
}

/**
 * Toggle favourite for a specific item.
 * @param {string} type - 'sale' | 'rent_personal' | 'rent_business'
 * @param {number} id - Item ID
 */
export async function toggleFavourite(type, id) {
  const response = await axiosClient.post(`/favourites/toggle/${type}/${id}`);
  return response.data;
}

/**
 * Check if an item is favourited.
 */
export async function isFavourite(type, id) {
  const response = await axiosClient.get(`/favourites/check/${type}/${id}`);
  return response.data.is_favourite;
}