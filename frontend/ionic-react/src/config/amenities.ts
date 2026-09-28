export interface Amenity {
  slug: string
  label: string
  icon: string
}

// Airbnb-style amenity list for the demo (personal + business).
//
// IMPORTANT:
// - The "3 Ionic components have 3 different icon maps" problem is real: they
//   resolve <AMENITY_ICONS[icon]> only for the icons each file imports. To stay
//   green, every `icon` below is one that ALL THREE maps already resolve
//   (wifi, snow, bed, paw, no-smoking, car, business, people, restaurant).
//   If you want fancier per-amenity icons later, update the icon maps in
//   PropertyCard.tsx / PropertyDetailsPage.tsx / BookingCardDetails.tsx FIRST.
// - `slug` is the source of truth: demo seeders + filter chips depend on these
//   exact slugs. Add new ones but never rename/remove existing ones.

export const PERSONAL_AMENITIES: Amenity[] = [
  { slug: 'wifi', label: 'WiFi', icon: 'wifi' },
  { slug: 'ac', label: 'Air Conditioning', icon: 'snow' },
  { slug: 'heating', label: 'Heating', icon: 'snow' },
  { slug: 'furnished', label: 'Furnished', icon: 'bed' },
  { slug: 'kitchen', label: 'Kitchen', icon: 'restaurant' },
  { slug: 'workspace', label: 'Dedicated Workspace', icon: 'business' },
  { slug: 'laundry', label: 'Laundry', icon: 'business' },
  { slug: 'parking', label: 'Free Parking', icon: 'car' },
  { slug: 'tv', label: 'Smart TV', icon: 'bed' },
  { slug: 'pets', label: 'Pets Allowed', icon: 'paw' },
  { slug: 'smoking', label: 'Smoking Allowed', icon: 'no-smoking' },
  { slug: 'bbq', label: 'BBQ Grill', icon: 'restaurant' },
]

export const BUSINESS_AMENITIES: Amenity[] = [
  { slug: 'wifi', label: 'WiFi', icon: 'wifi' },
  { slug: 'parking', label: 'Free Parking', icon: 'car' },
  { slug: 'ac', label: 'Air Conditioning', icon: 'snow' },
  { slug: 'meeting_rooms', label: 'Meeting Rooms', icon: 'business' },
  { slug: 'reception', label: 'Reception Area', icon: 'people' },
  { slug: 'kitchenette', label: 'Kitchenette', icon: 'restaurant' },
  { slug: 'workspace', label: 'Workspace', icon: 'business' },
  { slug: 'printer', label: 'Printer', icon: 'people' },
  { slug: 'coffee', label: 'Coffee Service', icon: 'restaurant' },
  { slug: 'security', label: '24/7 Security', icon: 'business' },
  { slug: 'elevator', label: 'Elevator', icon: 'car' },
  { slug: 'lounge', label: 'Lounge', icon: 'people' },
]

/**
 * Get the amenity list for a given listing type.
 * @param listingType - 'rent-personal' | 'rent-business'
 */
export function getAmenitiesForType(
  listingType: 'rent-personal' | 'rent-business',
): Amenity[] {
  if (listingType === 'rent-business') return BUSINESS_AMENITIES
  return PERSONAL_AMENITIES
}
