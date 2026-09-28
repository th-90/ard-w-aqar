import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonRow,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import type { InfiniteScrollCustomEvent, RefresherCustomEvent } from '@ionic/react'
import {
  calendarOutline,
  callOutline,
  checkmark,
  chevronForward,
  copyOutline,
  locationOutline,
  mailOutline,
  personCircle,
  star as starIcon,
} from 'ionicons/icons'
import EmptyState from '../components/EmptyState'
import PropertyCard from '../components/PropertyCard'
import RatingDisplay from '../components/RatingDisplay'
import ReviewsSheet from '../components/ReviewsSheet'
import { getUserListings, getUserProfile } from '../services/userService'
import { getUser } from '../services/authService'
import {
  getHostRatings,
  type RatingSummary,
} from '../services/ratingService'
import type { PaginatedData, Property, User } from '../types'

const PER_PAGE = 12

const BRAND_GRADIENT = 'linear-gradient(135deg, #2563eb, #6366f1)'

const glowShadow =
  '0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px rgba(37, 99, 235, 0.06)'

type ProfileFilter = 'all' | 'sale' | 'rent_personal' | 'rent_business'
type ProfileError = null | 'not_found' | 'unauthenticated' | 'error'

type ProfilePayload = Awaited<ReturnType<typeof getUserProfile>>
type ProfileUser = User & {
  middle_name?: string
  phone_number?: string
  country?: string
  created_at?: string
}

const EMPTY_META: PaginatedData<Property>['meta'] = {}

const FILTER_OPTIONS: { value: ProfileFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'sale', label: 'For Sale' },
  { value: 'rent_personal', label: 'For Rent Personal' },
  { value: 'rent_business', label: 'For Rent Business' },
]

type BadgeTone = 'primary' | 'secondary' | 'info' | 'warning'

const BASE_BADGE_STYLE: CSSProperties = {
  display: 'inline-block',
  padding: '7px 14px',
  borderRadius: 999,
  fontWeight: 700,
  textTransform: 'none',
  letterSpacing: '0.02em',
  fontSize: '0.78rem',
  whiteSpace: 'nowrap',
}

const BADGE_TINTS: Record<BadgeTone, CSSProperties> = {
  primary: { background: 'rgba(37, 99, 235, 0.1)', color: 'var(--awa-brand, #2563eb)' },
  secondary: { background: 'rgba(100, 116, 139, 0.12)', color: '#475569' },
  info: { background: 'rgba(13, 202, 240, 0.14)', color: '#0891b2' },
  warning: { background: 'rgba(255, 193, 7, 0.16)', color: '#b45309' },
}

function filterPillStyle(active: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    padding: '8px 18px',
    border: `1px solid ${active ? 'var(--awa-brand, #2563eb)' : 'var(--awa-border, #dae0e9)'}`,
    borderRadius: 999,
    background: active ? 'var(--awa-filter-active-bg, rgba(37, 99, 235, 0.1))' : '#ffffff',
    color: active ? 'var(--awa-brand, #2563eb)' : 'var(--awa-text-muted, #64748b)',
    fontSize: '0.85rem',
    fontWeight: active ? 700 : 500,
    letterSpacing: '0.01em',
    textTransform: 'none',
    cursor: 'pointer',
    boxShadow: glowShadow,
  }
}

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

function formatMemberSince(dateString?: string): string {
  if (!dateString) return 'N/A'
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
  })
}

function errorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status
}

function initialsOf(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'U'
  const words = trimmed.split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

const PublicProfilePage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const userId = Number(id)
  const userIdFinite = Number.isFinite(userId)

  const isOwnProfile = getUser().id !== undefined && Number(getUser().id) === userId

  const [profile, setProfile] = useState<ProfilePayload | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileError, setProfileError] = useState<ProfileError>(null)
  const [hostRatingSummary, setHostRatingSummary] =
    useState<RatingSummary | null>(null)

  const [listings, setListings] = useState<Property[]>([])
  const [listingMeta, setListingMeta] = useState(EMPTY_META)
  const [listingPage, setListingPage] = useState(1)
  const [listingLoading, setListingLoading] = useState(true)
  const [filter, setFilter] = useState<ProfileFilter>('all')
  const [copiedField, setCopiedField] = useState<null | 'email' | 'phone'>(null)
  const [reviewsOpen, setReviewsOpen] = useState(false)
  const loadingMoreRef = useRef(false)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const lastListingPage = listingMeta.last_page ?? 1
  const listingTotal = listingMeta.total ?? 0

  const loadProfile = useCallback(async () => {
    if (!userIdFinite) {
      setProfileError('error')
      setProfileLoading(false)
      return
    }
    setProfileLoading(true)
    setProfileError(null)
    try {
      const data = await getUserProfile(userId)
      setProfile(data)
      try {
        const ratings = await getHostRatings(userId, { per_page: 1 })
        setHostRatingSummary(ratings?.summary ?? null)
      } catch {
        setHostRatingSummary(null)
      }
    } catch (err) {
      const status = errorStatus(err)
      if (status === 404) setProfileError('not_found')
      else if (status === 401) setProfileError('unauthenticated')
      else setProfileError('error')
    } finally {
      setProfileLoading(false)
    }
  }, [userId, userIdFinite])

  const loadFirstListings = useCallback(async () => {
    if (!userIdFinite) return
    setListingLoading(true)
    try {
      const res = await getUserListings(userId, {
        page: 1,
        per_page: PER_PAGE,
        type: filter,
      })
      setListings(res.data || [])
      setListingMeta(res.meta || {})
      setListingPage(res.meta?.current_page ?? 1)
    } catch {
      setListings([])
      setListingMeta(EMPTY_META)
    } finally {
      setListingLoading(false)
    }
  }, [userId, userIdFinite, filter])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  useEffect(() => {
    loadFirstListings()
  }, [loadFirstListings])

  const handleRefresh = async (e: RefresherCustomEvent) => {
    if (userIdFinite) {
      try {
        const res = await getUserListings(userId, {
          page: 1,
          per_page: PER_PAGE,
          type: filter,
        })
        setListings(res.data || [])
        setListingMeta(res.meta || {})
        setListingPage(res.meta?.current_page ?? 1)
      } catch {
        // keep existing items
      }
    }
    e.detail.complete()
  }

  const handleInfinite = async (e: InfiniteScrollCustomEvent) => {
    if (!userIdFinite || loadingMoreRef.current) {
      e.target.complete()
      return
    }
    if (listingPage >= lastListingPage) {
      e.target.complete()
      return
    }
    loadingMoreRef.current = true
    const next = listingPage + 1
    try {
      const res = await getUserListings(userId, {
        page: next,
        per_page: PER_PAGE,
        type: filter,
      })
      setListings((prev) => appendUnique(prev, res.data || []))
      setListingMeta(res.meta || {})
      setListingPage(res.meta?.current_page ?? next)
    } catch {
      // keep existing items
    } finally {
      loadingMoreRef.current = false
      e.target.complete()
    }
  }

  async function handleCopy(field: 'email' | 'phone', value: string) {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(field)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedField(null), 2000)
    } catch {
      // clipboard unavailable
    }
  }

  let content: ReactNode = null

  if (profileLoading) {
    content = (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 96 }}>
        <IonSpinner name="crescent" />
      </div>
    )
  } else if (profileError === 'not_found' || profileError === 'unauthenticated' || profileError === 'error') {
    const is404 = profileError === 'not_found'
    const is401 = profileError === 'unauthenticated'
    content = (
      <div>
        <EmptyState
          icon={personCircle}
          title={is404 ? 'Profile Not Available' : is401 ? 'Login Required' : 'Something went wrong'}
          message={
            is404
              ? isOwnProfile
                ? 'Add a listing or Get a rating from a host to activate your profile.'
                : "This user doesn't have a public profile yet."
              : is401
                ? "You need to log in to view this user's profile."
                : "We couldn't load this profile. Please try again."
          }
        />
        <div style={{ padding: '0 24px', maxWidth: 360, margin: '0 auto' }}>
          {is404 ? (
            <IonButton expand="block" className="aa-btn-primary aa-btn-lg" onClick={() => navigate('/tabs/home')}>
              Back to Home
            </IonButton>
          ) : is401 ? (
            <IonButton expand="block" className="aa-btn-primary aa-btn-lg" onClick={() => navigate('/login')}>
              Log In
            </IonButton>
          ) : (
            <IonButton expand="block" className="aa-btn-primary aa-btn-lg" onClick={() => loadProfile()}>
              Retry
            </IonButton>
          )}
        </div>
      </div>
    )
  } else if (profile) {
    const user = profile.user as ProfileUser
    const fullName = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || 'User'
    const role = user.role && user.role !== 'user' ? user.role : null
    const stats = profile.stats
    const contact = profile.contact_info

    const avgHostRating =
      hostRatingSummary?.avg_host_rating ?? stats.avg_host_rating
    const totalHostRatings =
      hostRatingSummary?.total_ratings ?? stats.total_host_ratings

    const showRating = totalHostRatings > 0 || avgHostRating != null

    const listingCountLine =
      listingTotal > 0
        ? listings.length < listingTotal
          ? `Showing ${listings.length} of ${listingTotal} listing${
              listingTotal === 1 ? '' : 's'
            }`
          : `${listingTotal} listing${listingTotal === 1 ? '' : 's'}`
        : null

    content = (
      <div style={{ paddingBottom: 24 }}>
        <section className="awa-card" style={{ padding: 18, margin: 16, borderRadius: 20, boxShadow: glowShadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                position: 'relative',
                width: 84,
                height: 84,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: -4,
                  borderRadius: '50%',
                  background: BRAND_GRADIENT,
                  opacity: 0.9,
                }}
                aria-hidden="true"
              />
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  background: 'var(--awa-highlight-subtle, rgba(37, 99, 235, 0.04))',
                  border: '3px solid #ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {user.profile_picture_url && user.profile_picture_url !== '' ? (
                  <img
                    src={user.profile_picture_url}
                    alt={fullName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span style={{ color: 'var(--awa-brand, #2563eb)', fontSize: 26, fontWeight: 800 }}>
                    {initialsOf(fullName)}
                  </span>
                )}
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ margin: 0, color: 'var(--awa-text-primary)', fontSize: '1.25rem', lineHeight: 1.25 }}>
                {fullName}
              </h2>
              {role && (
                <span
                  style={{
                    display: 'inline-block',
                    marginTop: 4,
                    textTransform: 'capitalize',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: '#fff',
                    background: BRAND_GRADIENT,
                    padding: '3px 9px',
                    borderRadius: 999,
                    boxShadow: glowShadow,
                  }}
                >
                  {role}
                </span>
              )}
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  onClick={() => setReviewsOpen(true)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 2,
                    textAlign: 'left',
                  }}
                  aria-label="Host rating — view reviews"
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--awa-text-muted, #64748b)',
                    }}
                  >
                    Host rating
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {showRating ? (
                      <RatingDisplay
                        avgRating={avgHostRating}
                        totalRatings={totalHostRatings}
                        variant="full"
                        size="sm"
                      />
                    ) : (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: '0.85rem',
                          color: 'var(--awa-text-muted, #64748b)',
                        }}
                      >
                        <IonIcon
                          icon={starIcon}
                          size="14"
                          style={{ color: 'var(--awa-rating-empty, #adb5bd)' }}
                          aria-hidden="true"
                        />
                        No ratings yet
                      </span>
                    )}
                    <IonIcon
                      icon={chevronForward}
                      size="14"
                      style={{ color: 'var(--awa-text-muted, #64748b)' }}
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </div>
              <p
                style={{
                  margin: '6px 0 0',
                  color: 'var(--awa-text-muted)',
                  fontSize: '0.86rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <IonIcon icon={locationOutline} size="14" aria-hidden="true" />
                <span>{user.country || 'Location not specified'}</span>
              </p>
              {user.created_at && (
                <p style={{ margin: '4px 0 0', color: 'var(--awa-text-muted)', fontSize: '0.86rem' }}>
                  <IonIcon icon={calendarOutline} size="14" aria-hidden="true" /> Member since{' '}
                  {formatMemberSince(user.created_at)}
                </p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            {stats.total_listings > 0 && (
              <span className="stat-badge stat-badge--primary" style={{ ...BASE_BADGE_STYLE, ...BADGE_TINTS.primary }}>
                {stats.total_listings} {stats.total_listings === 1 ? 'Listing' : 'Listings'}
              </span>
            )}
            {stats.sales > 0 && (
              <span className="stat-badge stat-badge--secondary" style={{ ...BASE_BADGE_STYLE, ...BADGE_TINTS.secondary }}>
                {stats.sales} Sale
              </span>
            )}
            {stats.rent_personal > 0 && (
              <span className="stat-badge stat-badge--info" style={{ ...BASE_BADGE_STYLE, ...BADGE_TINTS.info }}>
                {stats.rent_personal} Rent Personal
              </span>
            )}
            {stats.rent_business > 0 && (
              <span className="stat-badge stat-badge--warning" style={{ ...BASE_BADGE_STYLE, ...BADGE_TINTS.warning }}>
                {stats.rent_business} Rent Business
              </span>
            )}
          </div>

          {contact && (
            <>
              <hr style={{ border: 'none', borderTop: '1px solid var(--awa-border)', margin: '18px 0' }} />
              {contact.email && (
                <div style={contactRowStyle}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, overflow: 'hidden' }}>
                    <div style={contactIconStyle}>
                      <IonIcon icon={mailOutline} size="18" aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--awa-text-muted)' }}>Email</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--awa-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {contact.email}
                      </div>
                    </div>
                  </div>
                  <button type="button" className="awa-pp-copy" onClick={() => handleCopy('email', contact.email)} style={copyButtonStyle} aria-label="Copy email">
                    <IonIcon icon={copiedField === 'email' ? checkmark : copyOutline} size="18" style={{ color: copiedField === 'email' ? '#16a34a' : 'var(--awa-text-muted)' }} aria-hidden="true" />
                  </button>
                </div>
              )}
              {contact.phone_number && (
                <div style={{ ...contactRowStyle, marginTop: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, overflow: 'hidden' }}>
                    <div style={contactIconStyle}>
                      <IonIcon icon={callOutline} size="18" aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--awa-text-muted)' }}>Phone</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--awa-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {contact.phone_number}
                      </div>
                    </div>
                  </div>
                  <button type="button" className="awa-pp-copy" onClick={() => handleCopy('phone', contact.phone_number)} style={copyButtonStyle} aria-label="Copy phone number">
                    <IonIcon icon={copiedField === 'phone' ? checkmark : copyOutline} size="18" style={{ color: copiedField === 'phone' ? '#16a34a' : 'var(--awa-text-muted)' }} aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section style={{ marginTop: 4 }}>
          <div style={{ padding: '0 16px' }}>
            <h2 style={{ margin: '0 0 10px', fontSize: '1.1rem', color: 'var(--awa-text-primary)' }}>
              Listings by {user.first_name || 'This Host'}
            </h2>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {FILTER_OPTIONS.map((option) => {
                const active = filter === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setFilter(option.value)}
                    className={active ? 'filter-btn filter-btn--active' : 'filter-btn'}
                    style={filterPillStyle(active)}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>

            {listingCountLine && (
              <p style={{ margin: 0, paddingBottom: 6, fontSize: '0.8rem', color: 'var(--awa-text-muted)' }}>
                {listingCountLine}
              </p>
            )}
          </div>

          {listingLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 40 }}>
              <IonSpinner name="crescent" />
            </div>
          ) : listings.length === 0 ? (
            <EmptyState
              title="No listings found"
              message="This user hasn't listed any properties matching the current filter."
            />
          ) : (
            <>
              <IonGrid>
                <IonRow className="ion-justify-content-start">
                  {listings.map((property) => (
                    <IonCol size="12" key={propertyKey(property)}>
                      <PropertyCard property={property} />
                    </IonCol>
                  ))}
                </IonRow>
              </IonGrid>

              <IonInfiniteScroll
                onIonInfinite={handleInfinite}
                threshold="100px"
                disabled={listingPage >= lastListingPage}
              >
                <IonInfiniteScrollContent
                  loadingSpinner="crescent"
                  loadingText="Loading more listings..."
                />
              </IonInfiniteScroll>
            </>
          )}
        </section>
      </div>
    )
  }

  return (
    <IonPage>
      <style>{`
        .awa-pp-copy:active { transform: scale(0.96); }
        .awa-pp-copy { transition: transform 0.12s ease; }
      `}</style>

      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tabs/home" />
          </IonButtons>
          <IonTitle style={{ fontWeight: 800 }}>Profile</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        {content}
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent
            pullingIcon="chevron-down-circle-outline"
            refreshingSpinner="crescent"
          />
        </IonRefresher>
      </IonContent>

      <ReviewsSheet
        open={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
        targetType="host"
        targetId={userId}
        title="Host Reviews"
      />
    </IonPage>
  )
}

const contactRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '12px 14px',
  border: '1px solid var(--awa-border)',
  borderRadius: 16,
  background: 'var(--awa-card-bg, #f8fafc)',
  boxShadow: glowShadow,
}

const contactIconStyle: CSSProperties = {
  width: 38,
  height: 38,
  borderRadius: 12,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'var(--awa-highlight-bg, rgba(37, 99, 235, 0.1))',
  color: 'var(--awa-brand, #2563eb)',
  flexShrink: 0,
}

const copyButtonStyle: CSSProperties = {
  flexShrink: 0,
  minWidth: 44,
  minHeight: 44,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: '1px solid var(--awa-border)',
  borderRadius: 12,
  background: '#ffffff',
  padding: 0,
  cursor: 'pointer',
  color: 'var(--awa-text-muted)',
}

export default PublicProfilePage