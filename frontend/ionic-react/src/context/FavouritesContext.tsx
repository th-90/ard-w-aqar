import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  FavouriteIds,
  getFavourites,
  toggleFavourite as toggleFavouriteApi,
} from '../services/propertyFavourite'
import { useAuth } from './AuthContext'
import { listingKey } from '../utils/property'
import type { ListingType, Property } from '../types'

const EMPTY_FAVOURITES: FavouriteIds = {
  sale: [],
  rent_personal: [],
  rent_business: [],
}

/**
 * Normalize the /favourites payload into a grouped ID map.
 * The backend returns a grouped object ({ sale: [...], rent_personal: [...], ... })
 * but we also tolerate an array of item objects for forward-compat.
 */
function normalizeFavourites(data: unknown): FavouriteIds {
  if (!data) return EMPTY_FAVOURITES

  if (Array.isArray(data)) {
    return data.reduce<FavouriteIds>(
      (acc, item) => {
        if (item && typeof item === 'object' && typeof item.id === 'number') {
          const key = listingKey(item as Property)
          if (!acc[key].includes(item.id)) acc[key].push(item.id)
        }
        return acc
      },
      { sale: [], rent_personal: [], rent_business: [] },
    )
  }

  const grouped = data as Partial<FavouriteIds>
  return {
    sale: Array.isArray(grouped.sale) ? grouped.sale : [],
    rent_personal: Array.isArray(grouped.rent_personal)
      ? grouped.rent_personal
      : [],
    rent_business: Array.isArray(grouped.rent_business)
      ? grouped.rent_business
      : [],
  }
}

interface FavouritesContextValue {
  favouriteIds: FavouriteIds
  isFavourite: (type: ListingType, id: number) => boolean
  toggle: (type: ListingType, id: number) => Promise<void>
}

const FavouritesContext = createContext<FavouritesContextValue>({
  favouriteIds: EMPTY_FAVOURITES,
  isFavourite: () => false,
  toggle: async () => {},
})

export const FavouritesProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated } = useAuth()
  const [favouriteIds, setFavouriteIds] = useState<FavouriteIds>(EMPTY_FAVOURITES)

  useEffect(() => {
    let active = true

    if (!isAuthenticated) {
      setFavouriteIds(EMPTY_FAVOURITES)
      return
    }

    getFavourites()
      .then((data) => {
        if (active) setFavouriteIds(normalizeFavourites(data))
      })
      .catch((error: unknown) => {
        const status = (error as { response?: { status?: number } })?.response
          ?.status
        if (status === 401) {
          if (active) setFavouriteIds(EMPTY_FAVOURITES)
        }
      })

    return () => {
      active = false
    }
  }, [isAuthenticated])

  const isFavourite = useCallback(
    (type: ListingType, id: number): boolean => {
      return (favouriteIds[type] || []).includes(id)
    },
    [favouriteIds],
  )

  const toggle = useCallback(async (type: ListingType, id: number) => {
    try {
      const result = await toggleFavouriteApi(type, id)
      setFavouriteIds((prev) => {
        const current = prev[type] || []
        if (result.is_favourite) {
          if (current.includes(id)) return prev
          return { ...prev, [type]: [...current, id] }
        }
        return { ...prev, [type]: current.filter((x) => x !== id) }
      })
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response
        ?.status
      if (status === 401) {
        return
      }
      throw error
    }
  }, [])

  const value = useMemo(
    () => ({ favouriteIds, isFavourite, toggle }),
    [favouriteIds, isFavourite, toggle],
  )

  return (
    <FavouritesContext.Provider value={value}>
      {children}
    </FavouritesContext.Provider>
  )
}

export const useFavourites = () => useContext(FavouritesContext)