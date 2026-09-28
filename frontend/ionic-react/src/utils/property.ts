import type { ListingType, Property } from '../types'

/**
 * Map a property to the type key used by the favourites API.
 * sale -> 'sale'; rent + business -> 'rent_business'; rent else -> 'rent_personal'.
 */
export function listingKey(p: Property): ListingType {
  if (p.listing_type === 'rent') {
    return p.rental_type === 'business' ? 'rent_business' : 'rent_personal'
  }
  return 'sale'
}

export function isRental(p: Property): boolean {
  return p.listing_type === 'rent'
}

export function isReservable(p: Property): boolean {
  return (
    p.listing_type === 'rent' &&
    p.rental_type === 'personal' &&
    p.rental_duration === 'short_term'
  )
}

export function getTypeLabel(p: Property): string {
  if (p.listing_type === 'rent') {
    if (p.rental_type === 'business') return 'Business Rental'
    return 'Personal Rental'
  }

  const type = (p.type || 'Apartment').toLowerCase()
  if (type === 'apartment') return 'Apartment'
  if (type === 'building') return 'Building'
  if (type === 'land') return 'Land'
  return p.type || 'Apartment'
}

export function formatPrice(price: string | number | undefined): string {
  if (price === undefined || price === null || price === '') return '0 JOD'
  return `${price} JOD`
}

/**
 * Price with a rental unit suffix: /night for personal rentals,
 * /day for business rentals. Sale prices keep no suffix.
 */
export function formatRentalPrice(
  price: string | number | undefined,
  listingType?: string,
  rentalType?: string,
): string {
  const base = formatPrice(price)
  if (listingType === 'rent') {
    if (rentalType === 'business') return `${base} / day`
    return `${base} / night`
  }
  return base
}

export function formatPropertyPrice(p: Property): string {
  return formatRentalPrice(p.price, p.listing_type, p.rental_type)
}

export function getDurationLabel(d: string | undefined): string {
  if (d === 'short_term') return 'Short Term'
  if (d === 'long_term') return 'Long Term'
  return d ?? 'N/A'
}

export interface Spec {
  label: string
  value: string
}

/**
 * Mirror the web app's PropertyCard.getSpecsHTML().
 * Only present values are rendered — no 'N/A' filler.
 */
export function getSpecs(p: Property): Spec[] {
  const specs: Spec[] = []
  const type = (p.type || '').toLowerCase()

  if (p.listing_type === 'rent') {
    if (p.rental_duration) {
      specs.push({ label: 'Duration', value: getDurationLabel(p.rental_duration) })
    }
    if (p.bedrooms) specs.push({ label: 'Beds', value: String(p.bedrooms) })
    if (p.bathrooms) specs.push({ label: 'Baths', value: String(p.bathrooms) })
    if (p.area) specs.push({ label: 'm²', value: String(p.area) })
    if (p.roommates) specs.push({ label: 'Roommates', value: String(p.roommates) })
  } else if (type === 'building') {
    if (p.floors) specs.push({ label: 'Floors', value: String(p.floors) })
    if (p.apartments) specs.push({ label: 'Apts', value: String(p.apartments) })
    if (p.area) specs.push({ label: 'm²', value: String(p.area) })
  } else if (type === 'apartment') {
    if (p.bedrooms) specs.push({ label: 'Beds', value: String(p.bedrooms) })
    if (p.bathrooms) specs.push({ label: 'Baths', value: String(p.bathrooms) })
    if (p.area) specs.push({ label: 'm²', value: String(p.area) })
  } else if (type === 'land') {
    if (p.area) specs.push({ label: 'm²', value: String(p.area) })
  }

  return specs
}