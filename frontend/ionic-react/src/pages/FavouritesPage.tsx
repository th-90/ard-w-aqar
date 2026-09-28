import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IonButton,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonIcon,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonRow,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import type { InfiniteScrollCustomEvent, RefresherCustomEvent } from '@ionic/react'
import { heartOutline } from 'ionicons/icons'
import EmptyState from '../components/EmptyState'
import PropertyCard from '../components/PropertyCard'
import Footer from '../components/Footer'
import { getFavouritedProperties } from '../services/propertyFavourite'
import { useFavourites } from '../context/FavouritesContext'
import { listingKey } from '../utils/property'
import type { PaginatedData, Property } from '../types'

const PER_PAGE = 12

const EMPTY_META: PaginatedData<Property>['meta'] = {}

const BRAND_GRADIENT = 'linear-gradient(135deg, #2563eb, #6366f1)'

const glowShadow =
  '0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px rgba(37, 99, 235, 0.06)'

function propertyKey(p: Property): string {
  return `${p.listing_type ?? 'sale'}:${p.rental_type ?? ''}:${p.id}`
}

function appendUnique(prev: Property[], fresh: Property[]): Property[] {
  const seen = new Set<string>()
  for (const p of prev) seen.add(propertyKey(p))
  const toAdd: Property[] = []
  for (const p of fresh) {
    const key = propertyKey(p)
    if (seen.has(key)) continue
    seen.add(key)
    toAdd.push(p)
  }
  return [...prev, ...toAdd]
}

const FavouritesPage = () => {
  const navigate = useNavigate()
  const { isFavourite } = useFavourites()
  const [properties, setProperties] = useState<Property[]>([])
  const [meta, setMeta] = useState(EMPTY_META)
  const [currentPage, setCurrentPage] = useState(1)
  const [initialLoading, setInitialLoading] = useState(true)
  const loadingMoreRef = useRef(false)

  const lastPage = meta.last_page ?? 1
  const total = meta.total ?? 0
  const visibleProperties = properties.filter((p) => isFavourite(listingKey(p), p.id))

  const handleRefresh = async (e: RefresherCustomEvent) => {
    try {
      const res = await getFavouritedProperties({ page: 1, per_page: PER_PAGE })
      setProperties(res.data || [])
      setMeta(res.meta || {})
      setCurrentPage(res.meta?.current_page ?? 1)
    } catch {
      // keep existing items
    } finally {
      e.detail.complete()
    }
  }

  const handleInfinite = async (e: InfiniteScrollCustomEvent) => {
    if (loadingMoreRef.current) {
      e.target.complete()
      return
    }
    if (currentPage >= lastPage) {
      e.target.complete()
      return
    }
    loadingMoreRef.current = true
    const next = currentPage + 1
    try {
      const res = await getFavouritedProperties({ page: next, per_page: PER_PAGE })
      setProperties((prev) => appendUnique(prev, res.data || []))
      setMeta(res.meta || {})
      setCurrentPage(res.meta?.current_page ?? next)
    } catch {
      // keep existing items
    } finally {
      loadingMoreRef.current = false
      e.target.complete()
    }
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      setInitialLoading(true)
      try {
        const res = await getFavouritedProperties({ page: 1, per_page: PER_PAGE })
        if (!active) return
        setProperties(res.data || [])
        setMeta(res.meta || {})
        setCurrentPage(res.meta?.current_page ?? 1)
      } catch {
        if (!active) return
        setProperties([])
        setMeta(EMPTY_META)
      } finally {
        if (active) setInitialLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const countLine =
    total > 0
      ? visibleProperties.length < total
        ? `Showing ${visibleProperties.length} of ${total} saved propert${
            total === 1 ? 'y' : 'ies'
          }`
        : `You've saved ${total} propert${total === 1 ? 'y' : 'ies'}`
      : null

  return (
    <IonPage>
      <style>{`
        .awa-fav-cta:active { transform: scale(0.98); }
        .awa-fav-cta { transition: transform 0.12s ease, box-shadow 0.2s ease; }
      `}</style>

      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonTitle style={{ fontWeight: 800 }}>My Favourites</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <div style={{ paddingBottom: 80 }}>
          {initialLoading ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                paddingTop: 96,
              }}
            >
              <IonSpinner name="crescent" />
            </div>
          ) : visibleProperties.length === 0 ? (
            <div>
              <EmptyState
                icon={heartOutline}
                title="No favourites yet"
                message="Browse properties and tap the heart to save them."
              />
              <div style={{ padding: '0 24px', maxWidth: 360, margin: '0 auto' }}>
                <IonButton
                  expand="block"
                  className="awa-fav-cta"
                  onClick={() => navigate('/tabs/listings')}
                  style={{
                    '--min-height': '50px',
                    '--border-radius': '14px',
                    '--background': BRAND_GRADIENT,
                    '--background-hover': BRAND_GRADIENT,
                    '--background-activated': BRAND_GRADIENT,
                    '--box-shadow': '0 8px 24px rgba(37, 99, 235, 0.32)',
                    fontWeight: 700,
                    textTransform: 'none' as const,
                  }}
                >
                  Browse Listings
                </IonButton>
              </div>
            </div>
          ) : (
            <>
              <div
                className="awa-card"
                style={{
                  margin: '12px 16px 16px',
                  padding: '18px 16px',
                  borderRadius: 20,
                  boxShadow: glowShadow,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: '50%',
                      background: 'rgba(236, 72, 153, 0.1)',
                      color: '#db2777',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <IonIcon icon={heartOutline} size="26" aria-hidden="true" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800, lineHeight: 1.1, color: 'var(--awa-text-primary, #0f172a)' }}>
                      {total}
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--awa-text-muted, #64748b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Saved Properties
                    </div>
                  </div>
                </div>
              </div>

              {countLine && (
                <div style={{ padding: '0 20px', marginBottom: 4 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '5px 12px',
                      borderRadius: 999,
                      background: 'var(--awa-highlight-subtle, rgba(37, 99, 235, 0.04))',
                      border: '1px solid var(--awa-border-light, #ebeff3)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      color: 'var(--awa-text-muted, #64748b)',
                    }}
                  >
                    {countLine}
                  </span>
                </div>
              )}

              <IonGrid>
                <IonRow className="ion-justify-content-start">
                  {visibleProperties.map((property) => (
                    <IonCol size="12" key={propertyKey(property)}>
                      <PropertyCard property={property} />
                    </IonCol>
                  ))}
                </IonRow>
              </IonGrid>

              <IonInfiniteScroll
                onIonInfinite={handleInfinite}
                threshold="100px"
                disabled={currentPage >= lastPage}
              >
                <IonInfiniteScrollContent
                  loadingSpinner="crescent"
                  loadingText="Loading more favourites..."
                />
              </IonInfiniteScroll>
            </>
          )}
        </div>

        <Footer />

        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent
            pullingIcon="chevron-down-circle-outline"
            refreshingSpinner="crescent"
          />
        </IonRefresher>
      </IonContent>
    </IonPage>
  )
}

export default FavouritesPage