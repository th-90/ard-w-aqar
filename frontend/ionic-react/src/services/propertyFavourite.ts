import axiosClient from '../api/axiosClient'
import type { ListingType, PaginatedData, Property } from '../types'

export interface FavouriteIds {
  sale: number[]
  rent_personal: number[]
  rent_business: number[]
}

const EMPTY_FAVOURITES: FavouriteIds = {
  sale: [],
  rent_personal: [],
  rent_business: [],
}

/**
 * Get all favourite IDs grouped by type.
 * Returns: { sale: [...], rent_personal: [...], rent_business: [...] }
 */
export async function getFavourites(): Promise<FavouriteIds> {
  const response = await axiosClient.get('/favourites')
  return response.data.data || EMPTY_FAVOURITES
}

/**
 * Get all favourited items (mixed types), paginated.
 */
export async function getFavouritedProperties(
  params: Record<string, unknown> = {},
): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/favourited-properties', { params })
  return response.data
}

/**
 * Toggle favourite for a specific item.
 */
export async function toggleFavourite(
  type: ListingType,
  id: number,
): Promise<{ is_favourite: boolean }> {
  const response = await axiosClient.post(`/favourites/toggle/${type}/${id}`)
  return response.data
}

/**
 * Check if an item is favourited.
 */
export async function isFavourite(type: ListingType, id: number): Promise<boolean> {
  const response = await axiosClient.get(`/favourites/check/${type}/${id}`)
  return response.data.is_favourite
}