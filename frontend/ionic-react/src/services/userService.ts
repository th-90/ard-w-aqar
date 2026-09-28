import axiosClient from '../api/axiosClient'
import type { PaginatedData, Property, User } from '../types'

/**
 * Get a user's public profile (requires auth).
 */
export async function getUserProfile(
  userId: number,
): Promise<{
  user: User
  stats: {
    total_listings: number
    sales: number
    rent_personal: number
    rent_business: number
    avg_host_rating: number | null
    total_host_ratings: number
  }
  contact_info: { email: string; phone_number: string } | null
}> {
  const response = await axiosClient.get(`/users/${userId}/profile`)
  return response.data.data
}

/**
 * Get a user's public listings (no auth required), paginated.
 */
export async function getUserListings(
  userId: number,
  params: Record<string, unknown> = {},
): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get(`/users/${userId}/listings`, { params })
  return response.data
}

/**
 * Update the current user's own profile.
 */
export async function updateMyProfile(
  data: Record<string, unknown>,
): Promise<{ message: string; data: User }> {
  const response = await axiosClient.put('/auth/profile', data)
  return response.data
}

/**
 * Upload the current user's profile picture.
 */
export async function uploadProfilePicture(
  file: File | Blob,
): Promise<{ message: string; data?: User }> {
  const formData = new FormData()
  formData.append('picture', file)

  const response = await axiosClient.post('/profile-picture', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data
}

/**
 * Delete the current user's profile picture.
 */
export async function deleteProfilePicture(): Promise<{ message: string }> {
  const response = await axiosClient.delete('/profile-picture')
  return response.data
}