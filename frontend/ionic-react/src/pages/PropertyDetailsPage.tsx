import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'
import {
  alertCircle,
  arrowUpOutline,
  bed,
  bonfire,
  business,
  cafe,
  car,
  checkmarkCircle,
  chevronBack,
  chevronForward,
  cloudOfflineOutline,
  flame,
  heart,
  heartOutline,
  helpCircle,
  laptop,
  locationOutline,
  lockClosedOutline,
  logoNoSmoking,
  paw,
  people,
  personCircle,
  print as printIcon,
  removeCircle,
  restaurant,
  shieldCheckmarkOutline,
  shirt,
  snow,
  tv,
  wifi,
} from 'ionicons/icons'
import { useLocation, useParams } from 'react-router-dom'
import type { Property } from '../types'
import {
  formatPrice,
  getSpecs,
  getTypeLabel,
  isRental,
  isReservable,
  listingKey,
} from '../utils/property'
import { getSale } from '../services/saleService'
import { getBusinessRental, getPersonalRental } from '../services/rentService'
import { useAuth } from '../context/AuthContext'
import { useFavourites } from '../context/FavouritesContext'
import { RatingDisplay } from '../components/RatingDisplay'
import { PhotoGallery } from '../components/PhotoGallery'
import { PropertyMap } from '../components/PropertyMap'
import ReservationSheet from '../components/ReservationSheet'
import ReviewsSheet from '../components/ReviewsSheet'
import { getAmenitiesForType } from '../config/amenities'

const VALID_TYPES = ['sale', 'rent_personal', 'rent_business']

type Status = 'loading' | 'ready' | 'notfound' | 'error'

const AMENITY_ICONS: Record<string, string> = {
  wifi,
  snow,
  bed,
  paw,
  'no-smoking': logoNoSmoking,
  car,
  business,
  people,
  restaurant,
  flame,
  laptop,
  shirt,
  tv,
  bonfire,
  print: printIcon,
  cafe,
  'shield-checkmark': shieldCheckmarkOutline,
  'arrow-up': arrowUpOutline,
}

const sectionStyle: CSSProperties = {
  borderTop: '1px solid var(--awa-border-light, #ebeff3)',
  paddingTop: '16px',
  marginTop: '20px',
}

const sectionHeadingStyle: CSSProperties = {
  margin: '0 0 12px',
  fontSize: '15px',
  fontWeight: 700,
  letterSpacing: '0.01em',
  color: 'var(--awa-text-primary, #0f172a)',
}

const glassHeaderStyle: CSSProperties = {
  background: 'var(--awa-navbar-bg, rgba(255, 255, 255, 0.82))',
  backdropFilter: 'var(--awa-navbar-blur, blur(16px) saturate(180%))',
  WebkitBackdropFilter: 'blur(16px) saturate(180%)',
  boxShadow: 'inset 0 -1px 0 var(--awa-border-light, #ebeff3)',
}

const actionBarStyle: CSSProperties = {
  position: 'relative',
  zIndex: 3,
  background: 'rgba(248, 250, 252, 0.88)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
  borderTop: '1px solid var(--awa-border, #dae0e9)',
  padding: '12px 16px',
  paddingBottom:
    'calc(12px + var(--ion-safe-area-bottom, env(safe-area-inset-bottom)))',
  boxShadow: '0 -6px 24px rgba(15, 23, 42, 0.08)',
}

const tapCss = `
.awa-tap {
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.awa-tap:active {
  transform: scale(0.985);
}
`

function getYoutubeEmbedUrl(url: string): string | null {
  const match = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  )
  return match ? `https://www.youtube.com/embed/${match[1]}` : null
}

function formatListingDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getTypeBadgeClass(property: Property): string {
  if (isRental(property)) {
    return property.rental_type === 'business'
      ? 'type-badge--business'
      : 'type-badge--personal'
  }

  switch ((property.type || '').trim().toLowerCase()) {
    case 'apartment':
      return 'type-badge--apartment'
    case 'building':
      return 'type-badge--building'
    case 'land':
      return 'type-badge--land'
    default:
      return 'type-badge--apartment'
  }
}

function hostName(host: Property['host']): string {
  if (!host) return ''
  return `${host.first_name ?? ''} ${host.last_name ?? ''}`.trim()
}

async function fetchProperty(type: string, id: number): Promise<Property> {
  if (type === 'sale') return getSale(id)
  if (type === 'rent_personal') return getPersonalRental(id)
  if (type === 'rent_business') return getBusinessRental(id)
  throw new Error('Unknown listing type')
}

const PropertyDetailsPage = () => {
  const { type, id } = useParams<{ type: string; id: string }>()
  const location = useLocation()
  const router = useIonRouter()

  const { user, isAuthenticated } = useAuth()
  const { isFavourite, toggle } = useFavourites()

  const stateProperty = (location.state as { property?: Property } | null)
    ?.property

  const [property, setProperty] = useState<Property | null>(
    stateProperty ?? null,
  )
  const [status, setStatus] = useState<Status>(stateProperty ? 'ready' : 'loading')
  const [reserveOpen, setReserveOpen] = useState(false)
  const [reviewsOpen, setReviewsOpen] = useState(false)

  const load = useCallback(async () => {
    const numId = Number(id)
    if (
      !type ||
      !VALID_TYPES.includes(type) ||
      !Number.isFinite(numId) ||
      numId <= 0
    ) {
      setProperty(null)
      setStatus('notfound')
      return
    }

    setStatus(stateProperty ? 'ready' : 'loading')

    try {
      const fresh = await fetchProperty(type, numId)
      setProperty(fresh)
      setStatus('ready')
    } catch (err) {
      const statusCode = (err as { response?: { status?: number } })?.response
        ?.status
      if (statusCode === 404) {
        setProperty(null)
        setStatus('notfound')
      } else if (!stateProperty) {
        setStatus('error')
      }
      }
  }, [type, id, stateProperty])

  useEffect(() => {
    void load()
  }, [load])

  const handleBack = () => {
    if (router.canGoBack()) {
      router.goBack()
    } else {
      router.push('/tabs/listings')
    }
  }

  if (!property || status !== 'ready') {
    return (
      <IonPage>
        <IonHeader>
          <IonToolbar>
            <IonButtons slot="start">
              <IonButton onClick={handleBack} aria-label="Back">
                <IonIcon slot="icon-only" icon={chevronBack} />
              </IonButton>
            </IonButtons>
            <IonTitle>Property Details</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent>
          {status === 'loading' && (
            <div style={{ textAlign: 'center', padding: '80px 16px' }}>
              <IonSpinner />
              <p style={{ color: 'var(--awa-text-muted)' }}>
                Loading property...
              </p>
            </div>
          )}

          {status === 'notfound' && (
            <div style={{ textAlign: 'center', padding: '60px 16px' }}>
              <IonIcon icon={alertCircle} size="56" color="medium" />
              <h2>Property not found</h2>
              <p style={{ color: 'var(--awa-text-muted)' }}>
                This property may have been removed or the link is incorrect.
              </p>
              <IonButton onClick={handleBack}>Back</IonButton>
            </div>
          )}

          {status === 'error' && (
            <div style={{ textAlign: 'center', padding: '60px 16px' }}>
              <IonIcon icon={cloudOfflineOutline} size="56" color="danger" />
              <h2>Something went wrong</h2>
              <p style={{ color: 'var(--awa-text-muted)' }}>
                We couldn't load this property. Check your connection and try
                again.
              </p>
              <IonButton onClick={() => void load()}>Retry</IonButton>
            </div>
          )}
        </IonContent>
      </IonPage>
    )
  }

  const key = listingKey(property)
  const favourite = isAuthenticated ? isFavourite(key, property.id) : false

  const isOwner =
    !!user && !!property.user_id && user.id === property.user_id

  const canReserve = isReservable(property) && !isOwner

  const amenities =
    isRental(property)
      ? getAmenitiesForType(
          property.rental_type === 'business' ? 'rent-business' : 'rent-personal',
        )
      : null

  const videoEmbed = property.video_url ? getYoutubeEmbedUrl(property.video_url) : null
  const host = property.host
  const hostFullName = hostName(host)
  const isApproximate =
    isRental(property) && property.rental_type === 'personal'

  return (
    <IonPage>
      <IonHeader translucent className="ion-no-border">
        <IonToolbar style={glassHeaderStyle}>
          <IonButtons slot="start">
            <IonButton onClick={handleBack} aria-label="Back">
              <IonIcon slot="icon-only" icon={chevronBack} />
            </IonButton>
          </IonButtons>
          <IonTitle>Property Details</IonTitle>
          {isAuthenticated && (
            <IonButtons slot="end">
              <IonButton
                aria-label={favourite ? 'Remove from favourites' : 'Add to favourites'}
                onClick={() =>
                  void toggle(key, property.id).catch(() => undefined)
                }
              >
                <IonIcon
                  slot="icon-only"
                  icon={favourite ? heart : heartOutline}
                  color={favourite ? 'danger' : undefined}
                  size="22"
                />
              </IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <style>{tapCss}</style>

        <div style={{ position: 'relative', minHeight: '100%', padding: '12px 12px 0' }}>
          <PhotoGallery
            photos={property.photos}
            fallbackLabel={property.name}
            fallbackImageUrl={property.primary_photo_url || property.image_url}
          />

          <div
            style={{
              position: 'relative',
              zIndex: 1,
              marginTop: 14,
              background: 'var(--awa-card-bg, #ffffff)',
              border: '1px solid var(--awa-surface-border, #eef1f6)',
              borderRadius: 20,
              boxShadow: '0 6px 20px rgba(16, 24, 40, 0.05)',
              padding: '18px 16px 28px',
              minHeight: 180,
            }}
          >
            <div style={{ maxWidth: 680, margin: '0 auto' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <span className={`type-badge ${getTypeBadgeClass(property)}`}>
                  {getTypeLabel(property)}
                </span>
                <span className="type-badge type-badge--secondary">
                  {isRental(property) ? 'For Rent' : 'For Sale'}
                </span>
              </div>

              <h1
                style={{
                  margin: '0 0 8px',
                  fontSize: '22px',
                  fontWeight: 600,
                  lineHeight: 1.3,
                  color: 'var(--awa-text-primary, #0f172a)',
                }}
              >
                {property.name || 'Unnamed Property'}
              </h1>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    color: 'var(--awa-text-muted, #64748b)',
                    fontSize: 14,
                    minWidth: 0,
                  }}
                >
                  <IonIcon
                    icon={locationOutline}
                    size="16"
                    style={{ color: 'var(--awa-brand, #2563eb)' }}
                  />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {property.location || 'Location not specified'}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => setReviewsOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                  }}
                  aria-label="View ratings and reviews"
                >
                  <RatingDisplay
                    avgRating={property.avg_listing_rating}
                    totalRatings={property.total_ratings}
                    variant="compact"
                    size="sm"
                    showCount
                  />
                  <IonIcon
                    icon={chevronForward}
                    size="13"
                    style={{ color: 'var(--awa-text-muted, #64748b)' }}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {host && (
                <button
                  type="button"
                  className="awa-tap"
                  onClick={() => router.push(`/profile/${host.id}`)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    width: '100%',
                    textAlign: 'left',
                    background: 'var(--awa-card-bg, #ffffff)',
                    border: '1px solid var(--awa-border, #dae0e9)',
                    borderRadius: 16,
                    padding: '12px 14px',
                    margin: '8px 0 4px',
                    cursor: 'pointer',
                    boxShadow: '0 1px 3px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
                  }}
                  aria-label={`View ${hostFullName || 'host'}'s profile`}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      overflow: 'hidden',
                      backgroundColor: 'var(--awa-image-bg, #f0f0f0)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {host.profile_picture_url ? (
                      <img
                        src={host.profile_picture_url}
                        alt={hostFullName || 'Host'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <IonIcon icon={personCircle} size="44" color="medium" />
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--awa-text-muted)' }}>
                      Listed by
                    </div>
                    <div
                      style={{
                        fontWeight: 600,
                        color: 'var(--awa-brand, #2563eb)',
                        fontSize: 15,
                      }}
                    >
                      {hostFullName || 'Property Host'}
                    </div>
                  </div>
                </button>
              )}

              <div
                className="property-price"
                style={{
                  fontSize: '1.6rem',
                  fontWeight: 700,
                  color: 'var(--awa-brand, #2563eb)',
                  margin: '12px 0 4px',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                {formatPrice(property.price)}
                {(canReserve || isRental(property)) && (
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      color: 'var(--awa-text-muted, #64748b)',
                    }}
                  >
                    {property.rental_type === 'business' ? '/ day' : '/ night'}
                  </span>
                )}
              </div>

              <section style={sectionStyle}>
                <h4 style={sectionHeadingStyle}>Property Specifications</h4>
                <div
                  className="spec-grid"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: 10,
                  }}
                >
                  {getSpecs(property).map((spec) => (
                    <div
                      className="spec-tile"
                      key={spec.label}
                      style={{
                        background:
                          'var(--awa-highlight-subtle, rgba(37, 99, 235, 0.04))',
                        border: '1px solid var(--awa-border-light, #ebeff3)',
                        borderRadius: 14,
                        padding: '10px 8px',
                        textAlign: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        className="spec-label"
                        style={{
                          fontSize: 11,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {spec.label}
                      </div>
                      <div
                        className="spec-value"
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          marginTop: 3,
                          color: 'var(--awa-text-primary, #0f172a)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {spec.value}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {amenities && (
                <section style={sectionStyle}>
                  <h4 style={sectionHeadingStyle}>Amenities</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {amenities.map((amenity) => {
                      const available =
                        (property.amenities?.[amenity.slug] ?? false) === true
                      return (
                        <div
                          key={amenity.slug}
                          aria-label={`${amenity.label}: ${
                            available ? 'available' : 'not available'
                          }`}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            gap: 2,
                            minWidth: 128,
                            padding: '10px 14px',
                            borderRadius: 14,
                            background: available
                              ? 'var(--awa-card-bg, #ffffff)'
                              : 'var(--awa-surface-muted, #f8fafc)',
                            border: available
                              ? '1px solid rgba(37, 99, 235, 0.22)'
                              : '1px solid var(--awa-border, #dae0e9)',
                            boxShadow: available
                              ? '0 2px 8px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))'
                              : 'none',
                            opacity: available ? 1 : 0.72,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <IonIcon
                              icon={AMENITY_ICONS[amenity.icon] ?? helpCircle}
                              size="16"
                              style={{
                                color: available
                                  ? 'var(--awa-brand, #2563eb)'
                                  : 'var(--awa-text-muted, #64748b)',
                                flexShrink: 0,
                              }}
                            />
                            <span
                              style={{
                                fontSize: 14,
                                fontWeight: available ? 600 : 400,
                                color: available
                                  ? 'var(--awa-text-primary, #0f172a)'
                                  : 'var(--awa-text-muted, #64748b)',
                              }}
                            >
                              {amenity.label}
                            </span>
                          </div>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11,
                              fontWeight: 600,
                              color: available
                                ? 'var(--awa-success, #22c55e)'
                                : 'var(--awa-text-muted, #64748b)',
                              marginLeft: 22,
                            }}
                          >
                            <IonIcon
                              icon={available ? checkmarkCircle : removeCircle}
                              size="12"
                              aria-hidden="true"
                            />
                            {available ? 'Available' : 'Not available'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {videoEmbed && (
                <section style={sectionStyle}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 12,
                    }}
                  >
                    <h4 style={sectionHeadingStyle}>Video Tour</h4>
                    <a
                      href={property.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontSize: 13,
                        color: 'var(--awa-brand, #2563eb)',
                        textDecoration: 'none',
                        fontWeight: 600,
                      }}
                    >
                      Watch on YouTube ↗
                    </a>
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      paddingBottom: '56.25%',
                      height: 0,
                      overflow: 'hidden',
                      borderRadius: 16,
                      backgroundColor: '#000',
                      boxShadow: '0 8px 24px var(--awa-shadow-medium, rgba(0, 0, 0, 0.06))',
                    }}
                  >
                    <iframe
                      src={videoEmbed}
                      title="Property Video Tour"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        border: 'none',
                      }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </section>
              )}

              {property.latitude != null &&
                property.longitude != null &&
                Number.isFinite(Number(property.latitude)) &&
                Number.isFinite(Number(property.longitude)) && (
                  <section style={sectionStyle}>
                    <h4 style={sectionHeadingStyle}>Location</h4>

                    {!isApproximate && property.address && (
                      <p
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          color: 'var(--awa-text-muted, #64748b)',
                          fontSize: 14,
                          margin: '0 0 12px',
                        }}
                      >
                        <IonIcon
                          icon={locationOutline}
                          size="16"
                          style={{ color: 'var(--awa-brand, #2563eb)', flexShrink: 0 }}
                        />
                        {property.address}
                      </p>
                    )}

                    {isApproximate && (
                      <div
                        style={{
                          backgroundColor: '#fff3cd',
                          border: '1px solid #ffeaa7',
                          borderRadius: 12,
                          padding: '10px 14px',
                          marginBottom: 12,
                          fontSize: 13,
                          color: '#856404',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <IonIcon
                          icon={lockClosedOutline}
                          size="15"
                          style={{ flexShrink: 0, marginTop: '2px' }}
                        />
                        <span>
                          <strong>Approximate location shown.</strong> Exact
                          address will be revealed 24hrs before the start of
                          booking date.
                        </span>
                      </div>
                    )}

                    <PropertyMap
                      latitude={property.latitude}
                      longitude={property.longitude}
                      listingType={property.listing_type}
                      rentalType={property.rental_type}
                      height="250px"
                    />
                  </section>
                )}

              <section style={sectionStyle}>
                <h4 style={sectionHeadingStyle}>Additional Information</h4>
                <div
                  style={{
                    background: 'var(--awa-card-bg, #ffffff)',
                    border: '1px solid var(--awa-border, #dae0e9)',
                    borderRadius: 14,
                    padding: '6px 14px',
                    fontSize: 14,
                    color: 'var(--awa-text-muted, #64748b)',
                    boxShadow: '0 1px 3px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderBottom: '1px solid var(--awa-border-light, #ebeff3)',
                    }}
                  >
                    <strong style={{ color: 'var(--awa-text-primary, #0f172a)' }}>
                      Listed on
                    </strong>
                    <span>
                      {property.created_at
                        ? formatListingDate(property.created_at)
                        : 'N/A'}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                    }}
                  >
                    <strong style={{ color: 'var(--awa-text-primary, #0f172a)' }}>
                      Last updated
                    </strong>
                    <span>
                      {property.updated_at
                        ? formatListingDate(property.updated_at)
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </IonContent>

      {canReserve && (
        <div style={actionBarStyle}>
          <IonButton
            expand="block"
            size="large"
            className="aa-btn-primary"
            onClick={() => {
              if (!isAuthenticated || !user) {
                router.push('/login')
                return
              }
              setReserveOpen(true)
            }}
          >
            Reserve
          </IonButton>
        </div>
      )}

      {reserveOpen && (
        <ReservationSheet
          property={property}
          onClose={() => setReserveOpen(false)}
        />
      )}

      <ReviewsSheet
        open={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
        targetType="listing"
        targetId={property.id}
        title="Reviews"
      />
    </IonPage>
  )
}

export default PropertyDetailsPage