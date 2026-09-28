import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import { close, star as starIcon } from 'ionicons/icons'
import { EmptyState } from './EmptyState'
import { RatingDisplay } from './RatingDisplay'
import {
  getHostRatings,
  getListingRatings,
  type Rating,
  type RatingSummary,
} from '../services/ratingService'

const PER_PAGE = 10

export interface ReviewsSheetProps {
  open: boolean
  onClose: () => void
  targetType: 'listing' | 'host'
  targetId: number
  title?: string
  initialSummary?: RatingSummary | null
}

const sheetStyle = {
  '--border-radius': '24px 24px 0 0',
  '--box-shadow': '0 -16px 48px rgba(2, 6, 23, 0.22)',
} as CSSProperties

const headerStyle: CSSProperties = {
  background: 'var(--awa-navbar-bg, rgba(248, 250, 252, 0.92))',
  backdropFilter: 'var(--awa-navbar-blur, blur(12px))',
  WebkitBackdropFilter: 'blur(12px)',
  boxShadow: 'inset 0 -1px 0 var(--awa-border-light, #ebeff3)',
}

const rowStyle: CSSProperties = {
  borderBottom: '1px solid var(--awa-border-light, #ebeff3)',
  paddingBottom: 16,
  marginBottom: 16,
}

function formatDate(dateString?: string | null): string {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function initialsOf(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'A'
  const words = trimmed.split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

function raterName(rating: Rating): string {
  const rater = rating.rater
  if (!rater) return 'Anonymous'
  const name = [rater.first_name, rater.last_name].filter(Boolean).join(' ').trim()
  return name || 'Anonymous'
}

function renderStars(value: number | null | undefined) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 1) return null
  const safe = Math.min(5, Math.max(1, Math.round(n)))
  return (
    <span
      role="img"
      aria-label={`${safe} out of 5 stars`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <IonIcon
          key={i}
          icon={starIcon}
          size="12"
          style={{ color: i <= safe ? '#ffc107' : '#dee2e6' }}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

export function ReviewsSheet({
  open,
  onClose,
  targetType,
  targetId,
  title = 'Reviews',
  initialSummary,
}: ReviewsSheetProps) {
  const [ratings, setRatings] = useState<Rating[]>([])
  const [summary, setSummary] = useState<RatingSummary | null>(
    initialSummary ?? null,
  )
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  // Reset state whenever the target changes.
  useEffect(() => {
    if (!open) return
    setRatings([])
    setSummary(initialSummary ?? null)
    setError('')
    setCurrentPage(1)
    setTotalPages(1)
  }, [open, targetType, targetId, initialSummary])

  const fetchPage = useCallback(
    async (page: number, append: boolean) => {
      if (!targetId) return
      if (append) setLoadingMore(true)
      else setLoading(true)
      setError('')

      try {
        const params = { page, per_page: PER_PAGE }
        const response =
          targetType === 'host'
            ? await getHostRatings(targetId, params)
            : await getListingRatings(targetId, params)

        const fresh = Array.isArray(response?.data) ? response.data : []
        setRatings((prev) => (append ? [...prev, ...fresh] : fresh))
        setSummary(response?.summary ?? null)
        setTotalPages(response?.meta?.last_page || 1)
      } catch (err) {
        console.error('Failed to load reviews:', err)
        const message = (err as { response?: { data?: { message?: string } } })
          ?.response?.data?.message
        setError(message || 'Could not load reviews. Please try again.')
        if (!append) {
          setRatings([])
          setSummary(null)
          setTotalPages(1)
        }
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [targetType, targetId],
  )

  useEffect(() => {
    if (!open) return
    void fetchPage(1, false)
  }, [open, fetchPage])

  const loadMore = () => {
    const next = currentPage + 1
    setCurrentPage(next)
    void fetchPage(next, true)
  }

  const totalRatings = summary?.total_ratings || 0
  const avgForHeader =
    targetType === 'host'
      ? summary?.avg_host_rating
      : summary?.avg_listing_rating
  const formattedAvg =
    avgForHeader != null && Number.isFinite(Number(avgForHeader))
      ? Number(avgForHeader).toFixed(1)
      : null

  return (
    <IonModal isOpen={open} onDidDismiss={onClose} style={sheetStyle}>
      <IonHeader className="ion-no-border">
        <IonToolbar style={headerStyle}>
          <IonTitle style={{ fontWeight: 800 }}>{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose} aria-label="Close">
              <IonIcon slot="icon-only" icon={close} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        {/* Header: avg + count + star row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: '6px 4px 18px',
            marginBottom: 8,
          }}
        >
          <div
            style={{
              flexShrink: 0,
              width: 72,
              height: 72,
              borderRadius: 20,
              background: 'linear-gradient(135deg, #2563eb, #6366f1)',
              color: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 10px 24px rgba(37, 99, 235, 0.35)',
            }}
          >
            <span style={{ fontSize: '1.7rem', fontWeight: 800, lineHeight: 1 }}>
              {formattedAvg ?? '—'}
            </span>
            <span style={{ fontSize: 10, opacity: 0.85, marginTop: 2 }}>
              {totalRatings} {totalRatings === 1 ? 'review' : 'reviews'}
            </span>
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--awa-text-muted, #64748b)',
                marginBottom: 6,
              }}
            >
              {targetType === 'host' ? 'Host rating' : 'Listing rating'}
            </div>
            <RatingDisplay
              avgRating={avgForHeader}
              totalRatings={totalRatings}
              variant="full"
              size="sm"
              showCount
            />
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <IonSpinner name="crescent" />
            <p style={{ color: 'var(--awa-text-muted)', marginTop: 10 }}>
              Loading reviews...
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            style={{
              color: 'var(--ion-color-danger)',
              fontSize: 13,
              textAlign: 'center',
              padding: '24px 0',
            }}
          >
            {error}
          </div>
        ) : ratings.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            message={
              targetType === 'host'
                ? "This host hasn't received any reviews yet."
                : "This listing hasn't received any reviews yet."
            }
          />
        ) : (
          <div>
            {ratings.map((rating) => (
              <div key={rating.id} style={rowStyle}>
                {/* Row 1: avatar + name + date */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    marginBottom: 8,
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      overflow: 'hidden',
                      backgroundColor: 'var(--awa-image-bg, #eef1f6)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--awa-brand, #2563eb)',
                    }}
                  >
                    {rating.rater?.profile_picture_url ? (
                      <img
                        src={rating.rater.profile_picture_url}
                        alt={raterName(rating)}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span>{initialsOf(raterName(rating))}</span>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {raterName(rating)}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                        color: 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {renderStars(rating.listing_rating)}
                      <span>{formatDate(rating.created_at)}</span>
                    </div>
                  </div>
                </div>

                {/* Row 2: review text */}
                {rating.review && (
                  <p
                    style={{
                      fontSize: 14,
                      color: 'var(--awa-text-primary, #0f172a)',
                      margin: 0,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {rating.review}
                  </p>
                )}

                {/* Row 3: host response */}
                {rating.host_response && (
                  <div
                    style={{
                      marginTop: 10,
                      marginLeft: 46,
                      backgroundColor: '#f8fafc',
                      borderLeft: '3px solid #0d6efd',
                      borderRadius: 8,
                      padding: '10px 12px',
                      fontSize: 13,
                      color: 'var(--awa-text-primary, #0f172a)',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        color: '#0d6efd',
                        fontSize: 12,
                        marginBottom: 4,
                      }}
                    >
                      Host response
                    </div>
                    {rating.host_response}
                  </div>
                )}
              </div>
            ))}

            {currentPage < totalPages && (
              <div style={{ padding: '8px 0 16px' }}>
                <IonButton
                  expand="block"
                  fill="outline"
                  className="aa-btn-outline"
                  disabled={loadingMore}
                  onClick={loadMore}
                  style={
                    {
                      margin: 0,
                      minHeight: 48,
                      '--border-radius': '14px',
                      '--color': 'var(--awa-brand, #2563eb)',
                      '--border-color': 'var(--awa-brand, #2563eb)',
                    } as CSSProperties
                  }
                >
                  {loadingMore ? 'Loading...' : 'Load more reviews'}
                </IonButton>
              </div>
            )}
          </div>
        )}
      </IonContent>
    </IonModal>
  )
}

export default ReviewsSheet