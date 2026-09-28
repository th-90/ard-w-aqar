import axiosClient from '../api/axiosClient'
import type { PaginatedData } from '../types'

export interface AvailabilityRange {
  check_in: string
  check_out: string
}

export interface Booking {
  id: number
  check_in: string
  check_out: string
  nights: number
  nightly_rate: number
  subtotal: number
  commission: number
  host_payout: number
  total_paid: number
  status: string
  payment_method: string
  payment_reference: string
  notes: string | null
  created_at: string
  listing?: Record<string, unknown>
  renter?: Record<string, unknown>
}

/**
 * Get blocked dates for a personal rental.
 */
export async function getAvailability(
  rentalId: number,
): Promise<AvailabilityRange[]> {
  const response = await axiosClient.get(`/rent-personal/${rentalId}/availability`)
  return response.data.data
}

/**
 * Check if a date range is available for a listing.
 */
export async function checkAvailability(
  rentalId: number,
  checkIn: string,
  checkOut: string,
): Promise<{ available: boolean; message: string }> {
  const response = await axiosClient.post('/bookings/check-availability', {
    rent_personal_id: rentalId,
    check_in: checkIn,
    check_out: checkOut,
  })
  return response.data
}

/**
 * Create a booking (with mock payment).
 */
export async function createBooking(
  rentalId: number,
  checkIn: string,
  checkOut: string,
  notes: string | null = null,
): Promise<Booking> {
  const response = await axiosClient.post('/bookings', {
    rent_personal_id: rentalId,
    check_in: checkIn,
    check_out: checkOut,
    notes,
  })
  return response.data.data
}

/**
 * Get all bookings for the current user (as a renter).
 */
export async function getMyBookings(
  params: Record<string, unknown> = {},
): Promise<PaginatedData<Booking>> {
  const response = await axiosClient.get('/my-bookings', { params })
  return response.data
}

/**
 * Get all bookings for the current user (as a host).
 */
export async function getHostBookings(
  params: Record<string, unknown> = {},
): Promise<PaginatedData<Booking>> {
  const response = await axiosClient.get('/host-bookings', { params })
  return response.data
}