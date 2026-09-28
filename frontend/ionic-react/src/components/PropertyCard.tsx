import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  ReactElement,
} from 'react'
import { memo, useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IonCard, IonCardContent, IonIcon } from '@ionic/react'
import {
  heart,
  heartOutline,
  imageOutline,
  locationOutline,
} from 'ionicons/icons'
import {
  bed,
  business,
  car,
  flame,
  laptop,
  logoNoSmoking,
  paw,
  people,
  print as printIcon,
  restaurant,
  shieldCheckmarkOutline,
  shirt,
  snow,
  tv,
  wifi,
  cafe,
  bonfire,
  arrowUpOutline,
} from 'ionicons/icons'
import type { Property } from '../types'
import {
  formatPropertyPrice,
  getSpecs,
  getTypeLabel,
  listingKey,
} from '../utils/property'
import { getAmenitiesForType } from '../config/amenities'
import { useAuth } from '../context/AuthContext'
import { useFavourites } from '../context/FavouritesContext'
import { RatingDisplay } from './RatingDisplay'

export interface PropertyCardProps {
  property: Property
  variant?: 'grid' | 'rail'
}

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

function getImageSource(property: Property): string | undefined {
  return property.primary_photo_url || property.image_url
}

function getBadgeModifier(property: Property): string {
  if (property.listing_type === 'rent') {
    return property.rental_type === 'business' ? '--business' : '--personal'
  }
  const type = (property.type || 'apartment').toLowerCase()
  if (type === 'building') return '--building'
  if (type === 'land') return '--land'
  return '--apartment'
}

const titleClampStyle: CSSProperties = {
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
}

function hashCode(text: string): number {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash)
}

function placeholderGradient(property: Property): string {
  const seed = hashCode(`${property.id ?? ''}:${property.name ?? ''}`)
  const hues = [212, 262, 174, 24]
  const hue = hues[seed % hues.length]
  return `linear-gradient(135deg, hsl(${hue} 48% 94%), hsl(${hue} 44% 84%))`
}

function PropertyCard({
  property,
  variant = 'grid',
}: PropertyCardProps): ReactElement {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { isFavourite, toggle } = useFavourites()

  const rail = variant === 'rail'

  const key = listingKey(property)
  const imageSrc = getImageSource(property)
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setImageFailed(false)
  }, [imageSrc])

  const specs = getSpecs(property)
  const favourite = isFavourite(key, property.id)

  const priceText = formatPropertyPrice(property)
  const amenityConfig = getAmenitiesForType(
    property.rental_type === 'business' ? 'rent-business' : 'rent-personal',
  )
  const amenityValues = property.amenities || {}

  const open = useCallback(() => {
    navigate(`/property/${key}/${property.id}`, {
      state: { property },
    })
  }, [key, navigate, property])

  const onFavourite = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    void toggle(key, property.id).catch(() => {})
  }

  const onKeyDown = (event: KeyboardEvent<HTMLIonCardElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      open()
    }
  }

  return (
    <IonCard
      className="property-card"
      onClick={open}
      role="button"
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{
        background: '#ffffff',
        border: '1px solid var(--awa-border-light)',
        borderRadius: 18,
        overflow: 'hidden',
        margin: 0,
        boxShadow:
          '0 1px 2px rgba(16,24,40,.04), 0 8px 24px rgba(37,99,235,.06)',
      }}
    >
      <div
        className="property-card__media"
        style={{
          position: 'relative',
          height: rail ? 150 : 200,
          background: 'var(--awa-image-bg)',
        }}
      >
        {isAuthenticated && (
          <button
            type="button"
            aria-label={
              favourite ? 'Remove from favourites' : 'Add to favourites'
            }
            className={
              favourite
                ? 'property-card__fav property-card__fav--on'
                : 'property-card__fav'
            }
            onClick={onFavourite}
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              zIndex: 3,
              width: 36,
              height: 36,
              minWidth: 36,
              minHeight: 36,
              border: '1px solid rgba(255,255,255,.6)',
              borderRadius: '50%',
              background: 'rgba(255,255,255,.9)',
              WebkitBackdropFilter: 'blur(8px)',
              backdropFilter: 'blur(8px)',
              boxShadow: '0 4px 12px rgba(15,23,42,.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              cursor: 'pointer',
              color: favourite ? '#ef4444' : '#0f172a',
            }}
          >
            <IonIcon icon={favourite ? heart : heartOutline} aria-hidden="true" />
          </button>
        )}

        {imageSrc && !imageFailed ? (
          <img
            src={imageSrc}
            alt={property.name || 'Property'}
            loading="lazy"
            onError={() => setImageFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <div
            role="img"
            aria-label={property.name || 'Property'}
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: 12,
              textAlign: 'center',
              background: placeholderGradient(property),
              color: 'var(--awa-text-muted)',
              fontSize: 12.5,
            }}
          >
            <IonIcon icon={imageOutline} size="34" aria-hidden="true" />
            <span
              style={{
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {property.name || 'Property'}
            </span>
          </div>
        )}

        <span
          className={`type-badge type-badge${getBadgeModifier(property)}`}
          style={{ position: 'absolute', top: 12, right: 12, zIndex: 2, boxShadow: '0 2px 8px rgba(15,23,42,.18)' }}
        >
          {getTypeLabel(property)}
        </span>
      </div>

      <IonCardContent style={{ padding: rail ? 13 : 16 }}>
        <span
          className="property-price"
          style={{
            display: 'inline-block',
            fontFamily: 'monospace',
            fontSize: rail ? 19 : 22,
            fontWeight: 700,
            lineHeight: 1.1,
            color: 'var(--awa-brand)',
          }}
        >
          {priceText}
        </span>

        <div className="property-rating" style={{ margin: '4px 0 8px' }}>
          <RatingDisplay
            avgRating={property.avg_listing_rating}
            totalRatings={property.total_ratings}
            variant="compact"
            showEmpty
          />
        </div>

        <div
          className="property-title"
          style={{
            ...titleClampStyle,
            fontSize: rail ? 14.5 : 15,
            fontWeight: 600,
            lineHeight: 1.35,
            margin: '0 0 4px',
            color: 'var(--awa-text-primary)',
          }}
        >
          {property.name || 'Unnamed Property'}
        </div>

        <div
          className="property-location"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            margin: '0 0 12px',
            fontSize: 12.5,
            color: 'var(--awa-text-muted)',
          }}
        >
          <IonIcon
            icon={locationOutline}
            size="13"
            style={{ flex: '0 0 auto', color: 'var(--awa-text-muted)' }}
            aria-hidden="true"
          />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {property.location || 'Location not specified'}
          </span>
        </div>

        {specs.length > 0 && (
          <div
            className="property-specs"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              paddingTop: 10,
              borderTop: '1px solid var(--awa-border-light)',
            }}
          >
            {specs.map((spec) => (
              <span
                key={spec.label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'rgba(37, 99, 235, 0.08)',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 500,
                  color: 'var(--awa-text-muted)',
                }}
              >
                <strong style={{ color: 'var(--awa-text-primary)', fontWeight: 600 }}>
                  {spec.value}
                </strong>
                {spec.label}
              </span>
            ))}
          </div>
        )}

        {property.listing_type === 'rent' && !rail && (
          <div
            className="property-amenities"
            style={{
              marginTop: 12,
              paddingTop: 12,
              borderTop: '1px solid var(--awa-border-light)',
            }}
          >
            <div className="property-amenities__label">Amenities</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px' }}>
              {amenityConfig.map((amenity) => {
                const Icon = AMENITY_ICONS[amenity.icon]
                const isAvailable = amenityValues[amenity.slug] === true
                return (
                  <span
                    key={amenity.slug}
                    title={amenity.label}
                    className="property-amenity"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                      fontWeight: 400,
                      color: isAvailable
                        ? 'var(--awa-text-dark, #212529)'
                        : '#adb5bd',
                      textDecoration: isAvailable ? 'none' : 'line-through',
                    }}
                  >
                    {Icon && (
                      <IonIcon
                        icon={Icon}
                        size="12"
                        style={{
                          flex: '0 0 auto',
                          color: isAvailable
                            ? 'var(--awa-accent, #0d6efd)'
                            : '#adb5bd',
                        }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{amenity.label}</span>
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </IonCardContent>
    </IonCard>
  )
}

export default memo(PropertyCard)