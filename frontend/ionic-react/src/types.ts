export interface User {
  id: number
  first_name?: string
  last_name?: string
  email?: string
  phone?: string
  role?: string
  is_agent?: boolean
  has_listings?: boolean
  email_verified?: boolean
  profile_picture_url?: string
}

export interface PropertyPhoto {
  id: number
  url: string
  is_primary?: boolean
}

export interface Property {
  id: number
  name?: string
  description?: string
  location?: string
  price?: string | number
  type?: string
  listing_type?: string
  rental_type?: string
  rental_duration?: string
  primary_photo_url?: string
  image_url?: string
  photos?: PropertyPhoto[]
  area?: number
  bedrooms?: number
  bathrooms?: number
  floors?: number
  apartments?: number
  roommates?: number
  amenities?: Record<string, boolean>
  latitude?: number
  longitude?: number
  address?: string
  video_url?: string
  user_id?: number
  host?: User
  avg_listing_rating?: number
  total_ratings?: number
  created_at?: string
  updated_at?: string
  _key?: string
}

export interface PaginatedData<T> {
  data: T[]
  meta: {
    current_page?: number
    last_page?: number
    total?: number
    per_page?: number
  }
}

export type ListingType = 'sale' | 'rent_personal' | 'rent_business'