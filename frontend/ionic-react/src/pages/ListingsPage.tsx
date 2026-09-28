import { useCallback, useEffect, useRef, useState } from 'react'
import {
  IonButton,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonLabel,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonRow,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import type {
  InfiniteScrollCustomEvent,
  RefresherCustomEvent,
  SearchbarCustomEvent,
  SegmentCustomEvent,
} from '@ionic/react'
import { useLocation } from 'react-router-dom'
import { cloudOfflineOutline } from 'ionicons/icons'
import type { PaginatedData, Property } from '../types'
import { getBusinessRentals, getPersonalRentals } from '../services/rentService'
import { getSales } from '../services/saleService'
import PropertyCard from '../components/PropertyCard'
import EmptyState from '../components/EmptyState'
import FilterChips from '../components/FilterChips'
import Footer from '../components/Footer'

type SegmentValue = 'sale' | 'rent_personal' | 'rent_business'
type FetchFn = (params: Record<string, unknown>) => Promise<PaginatedData<Property>>

const PER_PAGE = 12

const saleFilterOptions = [
  { value: 'all', label: 'All' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'building', label: 'Building' },
  { value: 'land', label: 'Land' },
]

const rentalFilterOptions = [
  { value: 'all', label: 'All Durations' },
  { value: 'short_term', label: 'Short Term' },
  { value: 'long_term', label: 'Long Term' },
]

const fetcherFor = (segment: SegmentValue): FetchFn => {
  if (segment === 'sale') return getSales
  if (segment === 'rent_personal') return getPersonalRentals
  return getBusinessRentals
}

function readSegmentParam(search: string): SegmentValue | null {
  const value = new URLSearchParams(search).get('segment')
  if (value === 'sale' || value === 'rent_personal' || value === 'rent_business') {
    return value
  }
  return null
}

const STYLES = `
/* ===== Glassy sticky filter / search bar ===== */
.awa-filters.listings-hero {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.78);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  border: 1px solid var(--awa-border-light);
  border-radius: 18px;
  padding: 14px 12px 6px;
  margin-bottom: 14px;
  box-shadow: 0 8px 24px rgba(16, 24, 40, 0.06);
}
/* ===== Soft segmented control ===== */
.awa-filters .awa-seg {
  --background: transparent;
  background: rgba(148, 163, 184, 0.18);
  border: 1px solid var(--awa-border-light);
  border-bottom: none;
  border-radius: 12px;
  padding: 3px;
  margin: 0 0 12px;
}
.awa-seg ion-segment-button {
  --background: transparent;
  --background-checked: #ffffff;
  --background-hover: rgba(255, 255, 255, 0.6);
  --color: var(--awa-text-muted);
  --color-checked: var(--awa-brand);
  --indicator-color: transparent;
  --indicator-box-shadow: none;
  --border-radius: 9px;
  border: none;
  min-height: 40px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}
.awa-seg ion-segment-button.segment-button-checked {
  background: #ffffff;
  box-shadow: 0 2px 10px rgba(37, 99, 235, 0.18);
}
.awa-filters .filter-chips-row.awa-fc-row {
  padding-bottom: 8px;
}
/* ===== Refined results caption ===== */
.awa-results {
  display: flex;
  align-items: baseline;
  gap: 5px;
  margin: 2px 2px 12px;
  font-size: 13px;
  color: var(--awa-text-muted);
}
.awa-results strong {
  color: var(--awa-text-primary);
  font-weight: 700;
  font-size: 15px;
  font-family: monospace;
}
/* ===== Skeleton loaders (shimmer) ===== */
@keyframes awa-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}
.awa-skeleton {
  background: #ffffff;
  border: 1px solid var(--awa-border-light);
  border-radius: 18px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px rgba(37, 99, 235, 0.06);
  margin: 0 0 16px;
}
.awa-skeleton__media {
  height: 170px;
  background: linear-gradient(90deg, var(--awa-skeleton-bg, #eef1f6) 25%, var(--awa-skeleton-shine, #f7f9fc) 37%, var(--awa-skeleton-bg, #eef1f6) 63%);
  background-size: 400% 100%;
  animation: awa-shimmer 1.4s ease infinite;
}
.awa-skeleton__body {
  padding: 16px 16px 18px;
}
.awa-skeleton__line {
  height: 14px;
  border-radius: 8px;
  margin-bottom: 10px;
  background: linear-gradient(90deg, var(--awa-skeleton-bg, #eef1f6) 25%, var(--awa-skeleton-shine, #f7f9fc) 37%, var(--awa-skeleton-bg, #eef1f6) 63%);
  background-size: 400% 100%;
  animation: awa-shimmer 1.4s ease infinite;
}
.awa-skeleton__line--price { width: 45%; height: 20px; }
.awa-skeleton__line--title { width: 80%; }
.awa-skeleton__line--location { width: 55%; height: 12px; }
.awa-skeleton__row {
  display: flex;
  gap: 8px;
  padding-top: 8px;
}
.awa-skeleton__pill {
  width: 70px;
  height: 26px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--awa-skeleton-bg, #eef1f6) 25%, var(--awa-skeleton-shine, #f7f9fc) 37%, var(--awa-skeleton-bg, #eef1f6) 63%);
  background-size: 400% 100%;
  animation: awa-shimmer 1.4s ease infinite;
}
/* ===== Property card polish (active feedback) ===== */
.property-card:active {
  transform: scale(0.98);
}
`

function SkeletonCard() {
  return (
    <div className="awa-skeleton" aria-hidden="true">
      <div className="awa-skeleton__media" />
      <div className="awa-skeleton__body">
        <div className="awa-skeleton__line awa-skeleton__line--price" />
        <div className="awa-skeleton__line awa-skeleton__line--title" />
        <div className="awa-skeleton__line awa-skeleton__line--location" />
        <div className="awa-skeleton__row">
          <div className="awa-skeleton__pill" />
          <div className="awa-skeleton__pill" />
          <div className="awa-skeleton__pill" />
        </div>
      </div>
    </div>
  )
}

const ListingsPage = () => {
  const location = useLocation()
  const [segment, setSegment] = useState<SegmentValue>(
    () => readSegmentParam(location.search) ?? 'sale',
  )
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [searchSubmit, setSearchSubmit] = useState('')
  const [properties, setProperties] = useState<Property[]>([])
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(false)
  const requestRef = useRef(0)

  const requestPage = useCallback(
    async (targetPage: number, append: boolean) => {
      const requestId = ++requestRef.current
      const params: Record<string, unknown> = {
        page: targetPage,
        per_page: PER_PAGE,
      }

      if (segment === 'sale') {
        if (filter !== 'all') params.type = filter
      } else {
        if (filter !== 'all') params.rental_duration = filter
      }
      if (searchSubmit.trim() !== '') params.search = searchSubmit.trim()

      if (append) setLoadingMore(true)
      else setLoading(true)
      setError(false)

      try {
        const response = await fetcherFor(segment)(params)
        if (requestId !== requestRef.current) return
        const items = response.data || []
        setProperties((prev) =>
          append && targetPage > 1 ? [...prev, ...items] : items,
        )
        setPage(targetPage)
        setTotal(response.meta?.total ?? items.length)
        setLastPage(response.meta?.last_page ?? 1)
      } catch (error) {
        console.error('Failed to fetch listings:', error)
        if (requestId === requestRef.current) {
          setError(true)
        }
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [segment, filter, searchSubmit],
  )

  useEffect(() => {
    void requestPage(1, false)
  }, [requestPage])

  useEffect(() => {
    const preset = readSegmentParam(location.search)
    if (preset) {
      setSegment(preset)
      setFilter('all')
      setSearch('')
      setSearchSubmit('')
    }
  }, [location.search])

  const hasMore = page < lastPage

  const handleSegment = (event: SegmentCustomEvent) => {
    setSegment((event.detail.value ?? 'sale') as SegmentValue)
    setFilter('all')
    setSearch('')
    setSearchSubmit('')
  }

  const handleFilterChange = (value: string) => {
    setFilter(value)
  }

  const handleSearchInput = (event: SearchbarCustomEvent) => {
    setSearch(event.detail.value ?? '')
  }

  const handleSearchKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') setSearchSubmit(search.trim())
  }

  const handleSearchClear = () => {
    setSearch('')
    setSearchSubmit('')
  }

  const handleRefresh = async (event: RefresherCustomEvent) => {
    try {
      await requestPage(1, false)
    } finally {
      event.target.complete()
    }
  }

  const handleInfinite = async (event: InfiniteScrollCustomEvent) => {
    if (hasMore && !loading && !loadingMore) {
      await requestPage(page + 1, true)
    }
    event.target.complete()
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle
            style={{
              fontFamily: 'monospace',
              textTransform: 'uppercase',
              fontWeight: 700,
              fontSize: '1.1rem',
              color: 'var(--ion-color-primary)',
            }}
          >
            Listings
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <style>{STYLES}</style>

        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent refreshingSpinner="circles" />
        </IonRefresher>

        <section
          style={{
            padding: '16px 16px',
            paddingBottom: 'calc(24px + var(--ion-safe-area-bottom))',
          }}
        >
          <div className="listings-hero awa-filters">
            <IonSegment
              value={segment}
              onIonChange={handleSegment}
              scrollable
              className="awa-seg"
            >
              <IonSegmentButton value="sale">
                <IonLabel>For Sale</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="rent_personal">
                <IonLabel>For Rent Personal</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="rent_business">
                <IonLabel>For Rent Business</IonLabel>
              </IonSegmentButton>
            </IonSegment>

            <IonSearchbar
              value={search}
              onIonInput={handleSearchInput}
              onKeyDown={handleSearchKeyDown}
              onIonClear={handleSearchClear}
              debounce={250}
              enterkeyhint="search"
              placeholder="Search by city, neighborhood, or property name..."
              showClearButton="focus"
            />

            <FilterChips
              options={segment === 'sale' ? saleFilterOptions : rentalFilterOptions}
              value={filter}
              onChange={handleFilterChange}
            />
          </div>

          {loading && properties.length === 0 ? (
            <div style={{ paddingTop: 4 }}>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '60px 16px' }}>
              <IonIcon icon={cloudOfflineOutline} size="56" color="danger" />
              <h2>Something went wrong</h2>
              <p style={{ color: 'var(--awa-text-muted)' }}>
                We couldn't load listings. Check your connection and try again.
              </p>
              <IonButton onClick={() => void requestPage(1, false)}>
                Retry
              </IonButton>
            </div>
          ) : properties.length === 0 ? (
            <EmptyState
              title="No properties found"
              message="Try changing your filters or search terms."
            />
          ) : (
            <>
              <div className="awa-results">
                <span>
                  {properties.length === 0
                    ? 'Showing 0 properties'
                    : `Showing ${properties.length} propert${properties.length === 1 ? 'y' : 'ies'}`}
                </span>
              </div>
              <IonGrid>
                <IonRow>
                  {properties.map((property) => (
                    <IonCol size="12" key={property._key || property.id}>
                      <PropertyCard property={property} />
                    </IonCol>
                  ))}
                </IonRow>
              </IonGrid>

              <IonInfiniteScroll
                onIonInfinite={handleInfinite}
                disabled={!hasMore}
                threshold="100px"
              >
                <IonInfiniteScrollContent
                  loadingSpinner="circles"
                  loadingText="Loading more properties..."
                />
              </IonInfiniteScroll>
            </>
          )}
        </section>

        <Footer />
      </IonContent>
    </IonPage>
  )
}

export default ListingsPage