import { useState } from 'react'
import type { ComponentProps, CSSProperties } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import {
  arrowUpOutline,
  bed,
  bonfire,
  business,
  cafe,
  calendarOutline,
  car,
  checkmarkCircle,
  chevronForward,
  close,
  flame,
  helpCircle,
  laptop,
  locationOutline,
  lockClosedOutline,
  logoNoSmoking,
  paw,
  people,
  personCircle,
  print as printIcon,
  receiptOutline,
  removeCircle,
  restaurant,
  shieldCheckmarkOutline,
  shirt,
  snow,
  star,
  tv,
  walletOutline,
  wifi,
} from 'ionicons/icons'
import type { Booking } from '../services/bookingService'
import type { Property } from '../types'
import { PhotoGallery } from './PhotoGallery'
import { RatingDisplay } from './RatingDisplay'
import { PropertyMap } from './PropertyMap'
import ReviewsSheet from './ReviewsSheet'
import { getAmenitiesForType } from '../config/amenities'
import { formatPrice, getSpecs, getTypeLabel } from '../utils/property'

type IonIconType = NonNullable<ComponentProps<typeof IonIcon>['icon']>

const BRAND_GRADIENT = 'linear-gradient(135deg, #2563eb, #6366f1)'

const AMENITY_ICONS: Record<string, IonIconType> = {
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

function statusTone(status: string): { bg: string; color: string; label: string } {
  switch (status) {
    case 'completed':
      return { bg: 'rgba(34, 197, 94, 0.14)', color: '#16a34a', label: 'Completed' }
    case 'confirmed':
      return { bg: 'rgba(37, 99, 235, 0.14)', color: '#2563eb', label: 'Confirmed' }
    case 'pending':
      return { bg: 'rgba(255, 193, 7, 0.2)', color: '#b45309', label: 'Pending' }
    case 'cancelled':
      return { bg: 'rgba(100, 116, 139, 0.16)', color: '#64748b', label: 'Cancelled' }
    default:
      return { bg: 'rgba(100, 116, 139, 0.16)', color: '#64748b', label: status || 'Unknown' }
  }
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—'
  const parts = String(iso).split('-')
  if (parts.length !== 3) return iso
  const [y, m, d] = parts.map((n) => parseInt(n, 10))
  if (!y || !m || !d) return iso
  const dt = new Date(y, m - 1, d)
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function hostName(host: Property['host']): string {
  if (!host) return ''
  return `${host.first_name ?? ''} ${host.last_name ?? ''}`.trim()
}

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

const fitCss = `
.awa-booking-sheet .ion-page {
  height: 100%;
  overflow: hidden;
}
.awa-booking-sheet ion-content {
  flex: 1 1 auto;
  min-height: 0;
  --overflow: auto;
}
.awa-booking-sheet ion-footer {
  flex: 0 0 auto;
}
.awa-tap {
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.awa-tap:active {
  transform: scale(0.985);
}
`

const footerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  flexShrink: 0,
  background: 'rgba(248, 250, 252, 0.92)',
  backdropFilter: 'blur(14px)',
  WebkitBackdropFilter: 'blur(14px)',
  borderTop: '1px solid var(--awa-border, #dae0e9)',
  padding: '12px 16px',
  paddingBottom: 'calc(12px + var(--ion-safe-area-bottom, env(safe-area-inset-bottom)))',
  boxShadow: '0 -6px 20px rgba(15, 23, 42, 0.06)',
}

export interface BookingCardDetailsProps {
  open: boolean
  booking: Booking | null
  onClose: () => void
  onRate?: (booking: Booking) => void
}

export function BookingCardDetails({ open, booking, onClose, onRate }: BookingCardDetailsProps) {
  const [reviewsOpen, setReviewsOpen] = useState(false)

  const listing = (booking?.listing ?? null) as Property | null
  const tone = statusTone(booking?.status ?? '')
  const host = listing?.host
  const hostFullName = hostName(host)
  const videoEmbed = listing?.video_url ? getYoutubeEmbedUrl(listing.video_url) : null
  const amenities = listing
    ? getAmenitiesForType('rent-personal')
    : []
  const specs = listing ? getSpecs(listing) : []

  const isApproximate = listing ? listing.rental_type === 'personal' : false

  return (
    <IonModal
      isOpen={open}
      onDidDismiss={onClose}
      breakpoints={[0, 1]}
      initialBreakpoint={1}
      className="awa-booking-sheet"
      style={
        {
          '--border-radius': '24px 24px 0 0',
          '--box-shadow': '0 -16px 48px rgba(2, 6, 23, 0.22)',
        } as CSSProperties
      }
    >
      <IonHeader className="ion-no-border">
        <IonToolbar
          style={{
            background: 'var(--awa-navbar-bg, rgba(248, 250, 252, 0.92))',
            backdropFilter: 'var(--awa-navbar-blur, blur(12px))',
            WebkitBackdropFilter: 'blur(12px)',
            boxShadow: 'inset 0 -1px 0 var(--awa-border-light, #ebeff3)',
          }}
        >
          <IonTitle>Booking Details</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose} aria-label="Close">
              <IonIcon slot="icon-only" icon={close} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <style>{fitCss}</style>

        {booking && (
          <div
            style={{
              position: 'relative',
              minHeight: '100%',
              padding: '12px 12px 0',
            }}
          >
            <div
              role="note"
              style={{
                marginBottom: 12,
                padding: '10px 12px',
                borderRadius: 10,
                background: '#fff3cd',
                border: '1px solid #ffeaa7',
                color: '#856404',
                fontSize: 13,
              }}
            >
              Demo booking only. No payment was collected or processed.
            </div>
            {listing && (
              <PhotoGallery
                photos={listing.photos}
                fallbackLabel={listing.name}
                fallbackImageUrl={listing.primary_photo_url || listing.image_url}
              />
            )}

            {listing && (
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
                    <span className="type-badge type-badge--personal">
                      {getTypeLabel(listing)}
                    </span>
                    <span className="type-badge type-badge--secondary">For Rent</span>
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
                    {listing.name || 'Unnamed Property'}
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
                        {listing.location || 'Location not specified'}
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
                        avgRating={listing.avg_listing_rating}
                        totalRatings={listing.total_ratings}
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
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        width: '100%',
                        background: 'var(--awa-card-bg, #ffffff)',
                        border: '1px solid var(--awa-border, #dae0e9)',
                        borderRadius: 16,
                        padding: '12px 14px',
                        margin: '8px 0 4px',
                        boxShadow: '0 1px 3px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
                      }}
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
                    </div>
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
                    {formatPrice(listing.price)}
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 500,
                        color: 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {listing.rental_type === 'business' ? '/ day' : '/ night'}
                    </span>
                  </div>

                  {/* ===== Booking summary ===== */}
                  <section
                    style={{
                      ...sectionStyle,
                      borderTop: 'none',
                      marginTop: 14,
                    }}
                  >
                    <div
                      style={{
                        border: '1px solid var(--awa-border-light, #ebeff3)',
                        borderRadius: 18,
                        overflow: 'hidden',
                        boxShadow: '0 4px 16px var(--awa-shadow-light, rgba(0, 0, 0, 0.05))',
                      }}
                    >
                      <div
                        style={{
                          background: BRAND_GRADIENT,
                          color: '#ffffff',
                          padding: '12px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 7,
                            fontWeight: 700,
                            fontSize: 14,
                          }}
                        >
                          <IonIcon icon={receiptOutline} size="17" aria-hidden="true" />
                          Your Booking
                        </span>
                        <span
                          style={{
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 800,
                            background: 'rgba(255, 255, 255, 0.2)',
                            color: '#ffffff',
                            textTransform: 'capitalize',
                          }}
                        >
                          {tone.label}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                          gap: 0,
                        }}
                      >
                        <BookingRow
                          icon={calendarOutline}
                          label="Check-in"
                          value={formatDate(booking.check_in)}
                        />
                        <BookingRow
                          icon={calendarOutline}
                          label="Check-out"
                          value={formatDate(booking.check_out)}
                        />
                        <BookingRow
                          icon={star}
                          label="Nights"
                          value={`${booking.nights} ${booking.nights === 1 ? 'night' : 'nights'}`}
                        />
                        <BookingRow
                          icon={walletOutline}
                          label="Nightly rate"
                          value={formatPrice(booking.nightly_rate)}
                        />
                      </div>

                      <div
                        style={{
                          borderTop: '1px dashed var(--awa-border, #dae0e9)',
                          padding: '4px 0',
                        }}
                      >
                        <CostRow label="Subtotal" value={formatPrice(booking.subtotal)} />
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 12,
                            padding: '10px 14px',
                            background: 'rgba(37, 99, 235, 0.06)',
                            borderTop: '1px solid var(--awa-border-light, #ebeff3)',
                          }}
                        >
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--awa-text-primary, #0f172a)',
                            }}
                          >
                            Demo total
                          </span>
                          <span
                            style={{
                              fontSize: 16,
                              fontWeight: 800,
                              color: 'var(--awa-brand, #2563eb)',
                            }}
                          >
                            {formatPrice(booking.total_paid)}
                          </span>
                        </div>
                      </div>

                      <div
                        style={{
                          borderTop: '1px solid var(--awa-border-light, #ebeff3)',
                          padding: '10px 14px 2px',
                          fontSize: 13,
                          color: 'var(--awa-text-muted, #64748b)',
                        }}
                      >
                        {booking.payment_reference && (
                          <MetaRow label="Demo reference" value={`Ref: ${booking.payment_reference}`} />
                        )}
                        {booking.payment_method && (
                          <MetaRow
                            label="Mock method"
                            value={String(booking.payment_method).replace(/_/g, ' ')}
                          />
                        )}
                        <MetaRow
                          label="Booked on"
                          valueTyped={formatDateTime(booking.created_at)}
                        />
                        {booking.notes && (
                          <div style={{ paddingBottom: 10 }}>
                            <strong style={{ color: 'var(--awa-text-primary, #0f172a)' }}>
                              Note:{' '}
                            </strong>
                            {booking.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {specs.length > 0 && (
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
                        {specs.map((spec) => (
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
                  )}

                  <section style={sectionStyle}>
                    <h4 style={sectionHeadingStyle}>Amenities</h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {amenities.map((amenity) => {
                        const available =
                          (listing.amenities?.[amenity.slug] ?? false) === true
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
                          href={listing.video_url}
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
                          boxShadow:
                            '0 8px 24px var(--awa-shadow-medium, rgba(0, 0, 0, 0.06))',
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

                  {listing.latitude != null &&
                    listing.longitude != null &&
                    Number.isFinite(Number(listing.latitude)) &&
                    Number.isFinite(Number(listing.longitude)) && (
                      <section style={sectionStyle}>
                        <h4 style={sectionHeadingStyle}>Location</h4>

                        {!isApproximate && listing.address && (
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
                            {listing.address}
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
                              <strong>Approximate location shown.</strong>{' '}
                              Exact address will be revealed 24hrs before the
                              start of booking date.
                            </span>
                          </div>
                        )}

                        <PropertyMap
                          latitude={listing.latitude}
                          longitude={listing.longitude}
                          listingType={listing.listing_type}
                          rentalType={listing.rental_type}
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
                        boxShadow:
                          '0 1px 3px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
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
                          {listing.created_at
                            ? formatListingDate(listing.created_at)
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
                          {listing.updated_at
                            ? formatListingDate(listing.updated_at)
                            : 'N/A'}
                        </span>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            )}

            {!listing && (
              <div
                style={{
                  background: 'var(--awa-card-bg, #ffffff)',
                  border: '1px solid var(--awa-surface-border, #eef1f6)',
                  borderRadius: 20,
                  padding: '18px 16px 28px',
                  marginTop: 0,
                }}
              >
                <div
                  style={{
                    border: '1px solid var(--awa-border-light, #ebeff3)',
                    borderRadius: 18,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      background: BRAND_GRADIENT,
                      color: '#ffffff',
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        fontWeight: 700,
                        fontSize: 14,
                      }}
                    >
                      <IonIcon icon={receiptOutline} size="17" aria-hidden="true" />
                      Your Booking
                    </span>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 800,
                        background: 'rgba(255, 255, 255, 0.2)',
                        color: '#ffffff',
                        textTransform: 'capitalize',
                      }}
                    >
                      {tone.label}
                    </span>
                  </div>
                  <div style={{ padding: '10px 14px 2px', fontSize: 13, color: 'var(--awa-text-muted, #64748b)' }}>
                    <MetaRow label="Check-in" value={formatDate(booking.check_in)} />
                    <MetaRow label="Check-out" value={formatDate(booking.check_out)} />
                    <MetaRow label="Nights" value={`${booking.nights} ${booking.nights === 1 ? 'night' : 'nights'}`} />
                    <MetaRow label="Nightly rate" value={formatPrice(booking.nightly_rate)} />
                    <MetaRow label="Demo total" valueTyped={formatPrice(booking.total_paid)} />
                  </div>
                </div>
                <p
                  style={{
                    marginTop: 16,
                    fontSize: 13,
                    color: 'var(--awa-text-muted, #64748b)',
                  }}
                >
                  The listing for this booking is no longer available.
                </p>
              </div>
            )}
          </div>
        )}
      </IonContent>

      <IonFooter style={footerStyle}>
        {booking?.status === 'completed' && onRate && (
          <IonButton
            style={{
              flex: 1,
              margin: 0,
              height: '50px',
              fontWeight: 600,
              fontSize: '16px',
              '--background': BRAND_GRADIENT,
              '--background-activated': 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
              '--background-focused': 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
              '--color': '#ffffff',
              '--border-radius': '16px',
              '--box-shadow': '0 10px 24px rgba(37, 99, 235, 0.35)',
            } as CSSProperties}
            onClick={() => onRate(booking)}
          >
            Rate your stay
          </IonButton>
        )}
        <IonButton
          fill="clear"
          onClick={onClose}
          style={{
            flex: booking?.status === 'completed' && onRate ? undefined : 1,
            margin: 0,
            height: '50px',
            fontWeight: 600,
            color: 'var(--awa-text-muted, #64748b)',
          }}
        >
          Close
        </IonButton>
      </IonFooter>

      <ReviewsSheet
        open={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
        targetType="listing"
        targetId={listing?.id ?? 0}
        title="Reviews"
      />
    </IonModal>
  )
}

function BookingRow({
  icon,
  label,
  value,
}: {
  icon: IonIconType
  label: string
  value: string
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 14px',
        borderTop: '1px solid var(--awa-border-light, #ebeff3)',
      }}
    >
      <IonIcon
        icon={icon}
        size="16"
        style={{ color: 'var(--awa-brand, #2563eb)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--awa-text-muted, #64748b)' }}>
          {label}
        </div>
        <div
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: 'var(--awa-text-primary, #0f172a)',
            marginTop: 1,
          }}
        >
          {value}
        </div>
      </div>
    </div>
  )
}

function CostRow({
  label,
  value,
  muted,
}: {
  label: string
  value: string
  muted?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        padding: '8px 14px',
      }}
    >
      <span style={{ fontSize: 13, color: 'var(--awa-text-muted, #64748b)' }}>
        {label}
      </span>
      <span
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: muted
            ? 'var(--awa-text-muted, #64748b)'
            : 'var(--awa-text-primary, #0f172a)',
        }}
      >
        {value}
      </span>
    </div>
  )
}

function MetaRow({
  label,
  value,
  valueTyped,
}: {
  label: string
  value?: string
  valueTyped?: string
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        paddingBottom: 8,
      }}
    >
      <span>{label}</span>
      <span style={{ fontWeight: 600, color: 'var(--awa-text-primary, #0f172a)' }}>
        {valueTyped ?? value}
      </span>
    </div>
  )
}

export default BookingCardDetails