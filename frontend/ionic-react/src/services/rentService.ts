import axiosClient from '../api/axiosClient'
import type { PaginatedData, Property } from '../types'

/*
|--------------------------------------------------------------------------
| RENT PERSONAL
|--------------------------------------------------------------------------
| Similar to Airbnb/Booking - individuals or groups.
| Can be short-term or long-term.
|--------------------------------------------------------------------------
*/

export async function getPersonalRentals(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/rent-personal', { params })
  return response.data
}

export async function getLatestPersonalRentals(limit = 6): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/rent-personal', { params: { limit } })
  return response.data
}

export async function getPersonalRental(id: number): Promise<Property> {
  const response = await axiosClient.get(`/rent-personal/${id}`)
  return response.data.data
}

export async function getMyPersonalRentals(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/my-rent-personal', { params })
  return response.data
}

export async function createPersonalRental(rentalData: Record<string, unknown>): Promise<Property> {
  const response = await axiosClient.post('/rent-personal', rentalData)
  return response.data.data
}

export async function updatePersonalRental(rentalId: number, rentalData: Record<string, unknown>): Promise<Property> {
  const response = await axiosClient.put(`/rent-personal/${rentalId}`, rentalData)
  return response.data.data
}

export async function deletePersonalRental(rentalId: number): Promise<void> {
  await axiosClient.delete(`/rent-personal/${rentalId}`)
}

/*
|--------------------------------------------------------------------------
| RENT BUSINESS
|--------------------------------------------------------------------------
| Business rentals:
| - Short-term: pop-up businesses
| - Long-term: office space
|--------------------------------------------------------------------------
*/

export async function getBusinessRentals(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/rent-business', { params })
  return response.data
}

export async function getLatestBusinessRentals(limit = 6): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/rent-business', { params: { limit } })
  return response.data
}

export async function getBusinessRental(id: number): Promise<Property> {
  const response = await axiosClient.get(`/rent-business/${id}`)
  return response.data.data
}

export async function getMyBusinessRentals(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  const response = await axiosClient.get('/my-rent-business', { params })
  return response.data
}

export async function createBusinessRental(rentalData: Record<string, unknown>): Promise<Property> {
  const response = await axiosClient.post('/rent-business', rentalData)
  return response.data.data
}

export async function updateBusinessRental(rentalId: number, rentalData: Record<string, unknown>): Promise<Property> {
  const response = await axiosClient.put(`/rent-business/${rentalId}`, rentalData)
  return response.data.data
}

export async function deleteBusinessRental(rentalId: number): Promise<void> {
  await axiosClient.delete(`/rent-business/${rentalId}`)
}

/*
|--------------------------------------------------------------------------
| COMBINED RENTALS
|--------------------------------------------------------------------------
| Fetch both personal and business rentals for the current user
| combined into a single list.
|--------------------------------------------------------------------------
*/

export async function getMyAllRentals(params: Record<string, unknown> = {}): Promise<PaginatedData<Property>> {
  try {
    const personalPromise = axiosClient.get('/my-rent-personal', { params })
    const businessPromise = axiosClient.get('/my-rent-business', { params })

    const results = await Promise.allSettled([personalPromise, businessPromise])

    const personalData =
      results[0].status === 'fulfilled' ? results[0].value.data.data || [] : []
    const businessData =
      results[1].status === 'fulfilled' ? results[1].value.data.data || [] : []

    const personalWithKey: Property[] = personalData.map((item: Property) => ({
      ...item,
      _key: `personal-${item.id}`,
    }))
    const businessWithKey: Property[] = businessData.map((item: Property) => ({
      ...item,
      _key: `business-${item.id}`,
    }))

    const combined = [...personalWithKey, ...businessWithKey]

    combined.sort(
      (a, b) =>
        new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
    )

    return {
      data: combined,
      meta: {
        total: combined.length,
        last_page: 1,
      },
    }
  } catch (error) {
    console.error('Failed to fetch my rentals:', error)
    return { data: [], meta: { total: 0, last_page: 1 } }
  }
}