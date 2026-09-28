import { useState } from 'react'
import type { CSSProperties } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import {
  checkmarkCircle,
  close,
  star as starIcon,
  starOutline,
} from 'ionicons/icons'
import { submitRating } from '../services/ratingService'

const MIN_REVIEW_LENGTH = 10
const MAX_REVIEW_LENGTH = 2000

export interface RatingSheetBooking {
  id: number
  listing?: Record<string, unknown> | { name?: string } | null
}

export interface RatingSheetProps {
  open: boolean
  onClose: () => void
  booking: RatingSheetBooking | null
  onSubmitted?: () => void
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

const primaryButtonStyle = {
  margin: 0,
  height: '50px',
  fontWeight: 600,
  fontSize: '16px',
  '--border-radius': '16px',
} as CSSProperties

/**
 * RatingSheet — submit a review for a completed booking.
 *
 * Dual REQUIRED selectors (listing + host) + optional review text
 * (10–2000 chars). Submits via ratingService.submitRating (booking-scoped).
 *
 * Error mapping (from RatingController, mirrors web RatingModal.jsx):
 *   401 → session expired
 *   403 → not your booking / not authenticated
 *   409 → booking already rated
 *   422 → booking not completed
 *   5xx → generic server error
 */
export function RatingSheet({
  open,
  onClose,
  booking,
  onSubmitted,
}: RatingSheetProps) {
  const [listingRating, setListingRating] = useState(0)
  const [hostRating, setHostRating] = useState(0)
  const [review, setReview] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [alreadyRated, setAlreadyRated] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const bookingId = booking?.id
  const listingName = (booking?.listing as { name?: string } | null)?.name
    ?.trim()

  const trimmedReview = review.trim()
  const reviewLength = trimmedReview.length
  const hasReview = reviewLength > 0
  const reviewTooShort = hasReview && reviewLength < MIN_REVIEW_LENGTH
  const reviewTooLong = reviewLength > MAX_REVIEW_LENGTH

  const canSubmit =
    listingRating >= 1 &&
    listingRating <= 5 &&
    hostRating >= 1 &&
    hostRating <= 5 &&
    !reviewTooShort &&
    !reviewTooLong &&
    !submitting

  const footerText =
    reviewTooShort
      ? `At least ${MIN_REVIEW_LENGTH} characters required`
      : reviewTooLong
        ? `Maximum ${MAX_REVIEW_LENGTH} characters`
        : null

  function reset() {
    setListingRating(0)
    setHostRating(0)
    setReview('')
    setError('')
    setAlreadyRated(false)
    setSubmitted(false)
  }

  function closeAfterSubmit() {
    onClose()
    window.setTimeout(reset, 250)
  }

  function handleOverlayDismiss() {
    if (submitting) return
    onClose()
    window.setTimeout(reset, 250)
  }

  async function handleSubmit() {
    if (!bookingId || submitting) return

    setSubmitting(true)
    setError('')
    setAlreadyRated(false)

    try {
      await submitRating(bookingId, {
        listing_rating: listingRating,
        host_rating: hostRating,
        review: trimmedReview.length > 0 ? trimmedReview : null,
      })
      setSubmitted(true)
      onSubmitted?.()
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response
        ?.status
      const serverMessage = (err as {
        response?: { data?: { message?: string } }
      })?.response?.data?.message

      if (status === 409) {
        setAlreadyRated(true)
        setError(serverMessage || 'This booking has already been rated.')
      } else if (status === 403) {
        setError(
          serverMessage || 'You are not authorized to rate this booking.',
        )
      } else if (status === 422) {
        setError(
          serverMessage ||
            'This booking cannot be rated at this time. Only completed bookings can be rated.',
        )
      } else if (status === 401) {
        setError('Your session has expired. Please log in again.')
      } else {
        setError(
          serverMessage || 'Could not submit your rating. Please try again.',
        )
      }
    } finally {
      setSubmitting(false)
    }
  }

  const activeTitle = submitted ? 'Review Submitted' : 'Rate your stay'

  const renderStarPicker = (
    label: string,
    value: number,
    onSelect: (n: number) => void,
  ) => (
    <div style={{ marginBottom: 18 }}>
      <div style={rowBetween}>
        <label
          style={{ fontSize: 14, fontWeight: 700, color: 'var(--awa-text-primary, #0f172a)' }}
        >
          {label} <span style={{ color: 'var(--ion-color-danger)' }}>*</span>
        </label>
        <span
          style={{
            fontSize: 13,
            minWidth: 32,
            textAlign: 'right',
            color: 'var(--awa-text-muted, #64748b)',
            fontWeight: 600,
          }}
        >
          {value > 0 ? `${value}/5` : '—'}
        </span>
      </div>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 2, marginTop: 6 }}
        role="radiogroup"
        aria-label={label}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star > 1 ? 's' : ''}`}
            disabled={submitting || submitted}
            onClick={() => onSelect(star)}
            style={{
              background: 'none',
              border: 'none',
              padding: '6px 4px',
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            <IonIcon
              icon={star <= value ? starIcon : starOutline}
              size="28"
              style={{ color: star <= value ? '#ffc107' : '#dee2e6' }}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </div>
  )

return (
    <IonModal
      isOpen={open}
      onDidDismiss={handleOverlayDismiss}
      style={sheetStyle}
    >
      <IonHeader className="ion-no-border">
        <IonToolbar style={headerStyle}>
          <IonTitle style={{ fontWeight: 800 }}>{activeTitle}</IonTitle>
          <IonButtons slot="end">
            <IonButton
              onClick={handleOverlayDismiss}
              disabled={submitting}
              aria-label="Close"
            >
              <IonIcon slot="icon-only" icon={close} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        {submitted ? (
          <div style={{ textAlign: 'center', padding: '32px 0 16px' }}>
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: '50%',
                margin: '0 auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(34, 197, 94, 0.12)',
                boxShadow: '0 10px 28px rgba(34, 197, 94, 0.15)',
              }}
            >
              <IonIcon icon={checkmarkCircle} size="64" color="success" />
            </div>
            <h2 style={{ color: 'var(--ion-color-success)', marginTop: 16 }}>
              Thanks for your review
            </h2>
            <p style={{ color: 'var(--awa-text-muted)', marginTop: 6 }}>
              Your feedback helps other renters.
            </p>
            <IonButton
              className="aa-btn-primary"
              style={{ ...primaryButtonStyle, marginTop: 20 }}
              onClick={closeAfterSubmit}
            >
              Done
            </IonButton>
          </div>
        ) : (
          <div>
            {listingName && (
              <p
                style={{
                  color: 'var(--awa-text-muted)',
                  fontSize: 14,
                  margin: '0 0 18px',
                  fontWeight: 600,
                }}
              >
                {listingName}
              </p>
            )}

            {renderStarPicker('Listing rating', listingRating, setListingRating)}
            {renderStarPicker('Host rating', hostRating, setHostRating)}

            <div style={{ marginBottom: 18 }}>
              <label
                htmlFor="rating-review"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 14,
                  fontWeight: 700,
                  color: 'var(--awa-text-primary, #0f172a)',
                }}
              >
                Review
                <span style={{ color: 'var(--awa-text-muted)', fontWeight: 400 }}>
                  (optional)
                </span>
              </label>
              <IonTextarea
                id="rating-review"
                value={review}
                onIonInput={(e) => setReview(String(e.detail.value ?? ''))}
                placeholder={`Share details about your stay (${MIN_REVIEW_LENGTH}–${MAX_REVIEW_LENGTH} characters)`}
                autoGrow
                maxlength={MAX_REVIEW_LENGTH}
                disabled={submitting}
                style={{
                  marginTop: 8,
                  '--background': 'var(--awa-card-bg, #f8fafc)',
                  '--border-radius': '14px',
                  border: '1px solid var(--awa-border, #dae0e9)',
                  padding: '0 12px',
                } as CSSProperties}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 4,
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    color: reviewTooShort || reviewTooLong
                      ? 'var(--ion-color-danger)'
                      : 'var(--awa-text-muted, #64748b)',
                  }}
                >
                  {footerText ?? ' '}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: 'var(--awa-text-muted, #64748b)',
                  }}
                >
                  {reviewLength}/{MAX_REVIEW_LENGTH}
                </span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  color: alreadyRated
                    ? '#b45309'
                    : 'var(--ion-color-danger)',
                  fontSize: 13,
                  margin: '8px 0',
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: alreadyRated
                    ? 'rgba(255, 193, 7, 0.16)'
                    : 'rgba(239, 68, 68, 0.1)',
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, paddingTop: 8 }}>
              <IonButton
                fill="clear"
                onClick={handleOverlayDismiss}
                disabled={submitting}
                style={{
                  margin: 0,
                  fontWeight: 600,
                  color: 'var(--awa-text-muted, #64748b)',
                }}
              >
                Cancel
              </IonButton>
              <IonButton
                className="aa-btn-primary"
                style={primaryButtonStyle}
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
              >
                {submitting ? 'Submitting...' : 'Submit Rating'}
              </IonButton>
            </div>
          </div>
        )}
      </IonContent>
    </IonModal>
  )
}

const rowBetween: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
}

export default RatingSheet