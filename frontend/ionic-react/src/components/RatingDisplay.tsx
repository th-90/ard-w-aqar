import type { CSSProperties } from 'react'
import { IonIcon } from '@ionic/react'
import { star as starIcon } from 'ionicons/icons'

export interface RatingDisplayProps {
  avgRating?: number | null
  totalRatings?: number
  variant?: 'compact' | 'full'
  size?: 'sm' | 'md' | 'lg'
  showCount?: boolean
  showEmpty?: boolean
  onClick?: () => void
  label?: string
}

const STAR_BASE = 'var(--awa-rating-base, #dee2e6)'
const STAR_GOLD = '#ffc107'
const STAR_GAP = 2
const STRONG_COLOR = 'var(--awa-rating-strong, #212529)'
const COUNT_COLOR = 'var(--awa-rating-count, #6c757d)'

function buttonStyle(): CSSProperties {
  return {
    background: 'none',
    border: 'none',
    padding: 0,
    textAlign: 'left',
    cursor: 'pointer',
  }
}

export function RatingDisplay({
  avgRating,
  totalRatings = 0,
  variant = 'compact',
  size = 'md',
  showCount = true,
  showEmpty = true,
  onClick,
  label = 'Rating',
}: RatingDisplayProps) {
  const count = Number.isFinite(Number(totalRatings))
    ? Math.max(0, Number(totalRatings))
    : 0

  const rawAvg = Number(avgRating)
  const hasRating = count > 0 && Number.isFinite(rawAvg) && rawAvg > 0

  const safeAvg = hasRating ? Math.min(5, Math.max(0, rawAvg)) : 0

  if (!hasRating) {
    if (!showEmpty) return null

    const emptyContent = (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
          color: 'var(--awa-rating-empty, #adb5bd)',
          fontSize: variant === 'compact' ? '13px' : '14px',
          userSelect: 'none',
        }}
      >
        <IonIcon
          icon={starIcon}
          size={variant === 'compact' ? '13' : '15'}
          style={{ color: STAR_BASE }}
          aria-hidden="true"
        />
        <span>No ratings yet</span>
      </span>
    )

    return onClick ? (
      <button type="button" onClick={onClick} style={buttonStyle()} aria-label={label}>
        {emptyContent}
      </button>
    ) : (
      emptyContent
    )
  }

  const formattedAvg = safeAvg.toFixed(1)
  const ariaLabel = `${label}: ${formattedAvg} out of 5 stars, ${count} ${
    count === 1 ? 'review' : 'reviews'
  }`

  if (variant === 'compact') {
    const compactContent = (
      <span
        role="img"
        aria-label={ariaLabel}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
          fontSize: '13px',
          lineHeight: 1,
        }}
      >
        <IonIcon icon={starIcon} size="13" style={{ color: STAR_GOLD }} aria-hidden="true" />
        <strong style={{ color: STRONG_COLOR }}>{formattedAvg}</strong>
        {showCount && (
          <span style={{ color: COUNT_COLOR }}>({count})</span>
        )}
      </span>
    )

    return onClick ? (
      <button
        type="button"
        onClick={onClick}
        style={{ ...buttonStyle(), cursor: 'pointer' }}
        aria-label={ariaLabel}
      >
        {compactContent}
      </button>
    ) : (
      compactContent
    )
  }

  const starPx = size === 'lg' ? 20 : size === 'sm' ? 14 : 16
  const pct = (safeAvg / 5) * 100
  const starRowWidth = starPx * 5 + STAR_GAP * 4
  const overlayWidth = (starRowWidth * pct) / 100

  const renderStars = (color: string) => (
    <div style={{ display: 'inline-flex', gap: `${STAR_GAP}px` }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <IonIcon
          key={i}
          icon={starIcon}
          size={`${starPx}`}
          style={{ color }}
          aria-hidden="true"
        />
      ))}
    </div>
  )

  const fullContent = (
    <div
      role="img"
      aria-label={ariaLabel}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        flexWrap: 'wrap',
      }}
    >
      <div
        style={{
          position: 'relative',
          display: 'inline-block',
          lineHeight: 1,
          whiteSpace: 'nowrap',
        }}
      >
        {renderStars(STAR_BASE)}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${overlayWidth}px`,
            overflow: 'hidden',
            pointerEvents: 'none',
            lineHeight: 0,
          }}
          aria-hidden="true"
        >
          {renderStars(STAR_GOLD)}
        </div>
      </div>

      <span style={{ fontSize: size === 'lg' ? '18px' : '14px', lineHeight: 1 }}>
        <strong style={{ color: STRONG_COLOR }}>{formattedAvg}</strong>
        {showCount && (
          <span style={{ color: COUNT_COLOR, marginLeft: '4px' }}>
            ({count} {count === 1 ? 'review' : 'reviews'})
          </span>
        )}
      </span>
    </div>
  )

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      style={{ ...buttonStyle(), cursor: 'pointer' }}
      aria-label={ariaLabel}
    >
      {fullContent}
    </button>
  ) : (
    fullContent
  )
}

export default RatingDisplay