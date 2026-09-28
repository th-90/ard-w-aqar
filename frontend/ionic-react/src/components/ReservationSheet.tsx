import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonDatetime,
  IonFooter,
  IonHeader,
  IonIcon,
  IonModal,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import {
  calendarOutline,
  checkmarkCircle,
  chevronBack,
  close,
  informationCircle,
  locationOutline,
  warning,
} from 'ionicons/icons'
import type { Property } from '../types'
import { formatPrice } from '../utils/property'
import type { AvailabilityRange, Booking } from '../services/bookingService'
import { checkAvailability, createBooking, getAvailability } from '../services/bookingService'

export interface ReservationSheetProps {
  property: Property
  onClose: () => void
}

type Step = 'dates' | 'payment' | 'success'
type DateField = 'checkIn' | 'checkOut'

const DAY_MS = 86_400_000

const toISODate = (d: Date): string => {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

const normalizeISO = (value: string): string | null => {
  const day = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
}

const prettyDate = (iso: string): string =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

const apiErrorMessage = (err: unknown, fallback: string): string => {
  const message = (err as { response?: { data?: { message?: string } } })?.response
    ?.data?.message
  return message || fallback
}

const errorTextStyle: CSSProperties = {
  color: 'var(--ion-color-danger)',
  fontSize: '13px',
  margin: '8px 0 0',
}

const brandGradient = 'linear-gradient(135deg, #2563eb, #6366f1)'

const infoNoteStyle: CSSProperties = {
  backgroundColor: '#fff3cd',
  border: '1px solid #ffeaa7',
  borderRadius: '12px',
  padding: '10px 14px',
  margin: '12px 0',
  fontSize: '13px',
  color: '#856404',
  display: 'flex',
  alignItems: 'flex-start',
  gap: '8px',
}

const summaryCardOuterStyle: CSSProperties = {
  position: 'relative',
  backgroundColor: 'var(--awa-card-bg, #f8fafc)',
  border: '1px solid var(--awa-border-light, #ebeff3)',
  borderRadius: '16px',
  padding: '12px 14px 12px 18px',
  marginBottom: '16px',
  fontSize: '14px',
  boxShadow: '0 1px 3px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
  overflow: 'hidden',
}

const summaryAccentStyle: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  bottom: 0,
  width: '5px',
  background: brandGradient,
  borderRadius: '4px 0 0 4px',
}

const breakdownCardStyle: CSSProperties = {
  backgroundColor: '#f0f7ff',
  border: '1px solid #cfe2ff',
  borderRadius: '14px',
  padding: '16px',
  marginTop: '12px',
  marginBottom: '16px',
}

const dateCardStyle = (active: boolean, disabled = false): CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
  width: '100%',
  textAlign: 'left',
  minHeight: '66px',
  padding: '12px 16px',
  marginBottom: '10px',
  borderRadius: '16px',
  cursor: disabled ? 'default' : 'pointer',
  opacity: disabled ? 0.55 : 1,
  background: active
    ? 'var(--awa-highlight-subtle, rgba(37, 99, 235, 0.04))'
    : 'var(--awa-card-bg, #f8fafc)',
  border: active
    ? '1.5px solid var(--awa-brand, #2563eb)'
    : '1px solid var(--awa-border, #dae0e9)',
  boxShadow: active
    ? '0 6px 16px rgba(37, 99, 235, 0.12)'
    : '0 1px 3px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
  transition: 'transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease',
})

const primaryButtonStyle = {
  flex: 1,
  margin: 0,
  height: '50px',
  fontWeight: 600,
  fontSize: '16px',
  '--background': brandGradient,
  '--background-activated': 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
  '--background-focused': 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
  '--color': '#ffffff',
  '--color-activated': '#ffffff',
  '--border-radius': '16px',
  '--box-shadow': '0 10px 24px rgba(37, 99, 235, 0.35)',
} as CSSProperties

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

const sheetTapCss = `
.awa-sheet-tap {
  transition: transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease;
}
.awa-sheet-tap:active {
  transform: scale(0.98);
}
.awa-reserve-sheet .ion-page {
  height: 100%;
  overflow: hidden;
}
.awa-reserve-sheet ion-content {
  flex: 1 1 auto;
  min-height: 0;
  --overflow: auto;
}
.awa-reserve-sheet ion-footer {
  flex: 0 0 auto;
}
`

function SummaryCard({ children }: { children: ReactNode }) {
  return (
    <div style={summaryCardOuterStyle}>
      <span style={summaryAccentStyle} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

const rowBetween: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
}

export function ReservationSheet({ property, onClose }: ReservationSheetProps) {
  const todayISO = toISODate(new Date())

  const [step, setStep] = useState<Step>('dates')
  const [checkIn, setCheckIn] = useState<string | null>(null)
  const [checkOut, setCheckOut] = useState<string | null>(null)
  const [activeField, setActiveField] = useState<DateField | null>(null)

  const [blockedRanges, setBlockedRanges] = useState<AvailabilityRange[]>([])
  const [loadingAvailability, setLoadingAvailability] = useState(true)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [booking, setBooking] = useState<Booking | null>(null)

  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        const data = await getAvailability(property.id)
        if (active) setBlockedRanges(data)
      } catch (err) {
        console.error('Failed to load availability:', err)
      } finally {
        if (active) setLoadingAvailability(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [property.id])

  const blockedDates = useMemo(() => {
    const blocked = new Set<string>()
    for (const range of blockedRanges) {
      let day = new Date(`${range.check_in}T00:00:00`)
      const end = new Date(`${range.check_out}T00:00:00`)
      while (day < end) {
        blocked.add(toISODate(day))
        day.setDate(day.getDate() + 1)
      }
    }
    return blocked
  }, [blockedRanges])

  const isDateEnabled = (iso: string): boolean => {
    const day = iso.slice(0, 10)
    if (day < todayISO) return false
    if (blockedDates.has(day)) return false
    if (activeField === 'checkOut' && checkIn && day <= checkIn) return false
    return true
  }

  const nights =
    checkIn && checkOut
      ? Math.round(
          (new Date(`${checkOut}T00:00:00`).getTime() -
            new Date(`${checkIn}T00:00:00`).getTime()) /
            DAY_MS,
        )
      : 0

  const nightlyRate = parseFloat(String(property.price)) || 0
  const subtotal = nights * nightlyRate

  const activeDateValue: string | undefined =
    (activeField === 'checkIn' ? checkIn : checkOut) ?? undefined
  const activeMin =
    activeField === 'checkOut' ? addDays(checkIn ?? todayISO, 1) : todayISO

  const toggleField = (field: DateField) => {
    if (field === 'checkOut' && !checkIn) return
    setActiveField((prev) => (prev === field ? null : field))
  }

  const onDateSelected = (event: { detail: { value?: string | string[] | null } }) => {
    const raw = event.detail.value
    const iso = Array.isArray(raw) ? raw[0] : raw
    if (!iso) return
    const day = normalizeISO(iso)
    if (!day) return

    if (activeField === 'checkIn') {
      setCheckIn(day)
      if (checkOut && day >= checkOut) setCheckOut(null)
    } else if (activeField === 'checkOut') {
      if (checkIn && day <= checkIn) return
      setCheckOut(day)
    }
  }

  const handleProceedToDemo = async () => {
    if (!checkIn || !checkOut) {
      setError('Please select both check-in and check-out dates.')
      return
    }
    if (nights < 1) {
      setError('Minimum stay is 1 night.')
      return
    }

    setError('')
    setSubmitting(true)

    try {
      const result = await checkAvailability(property.id, checkIn, checkOut)
      if (!result.available) {
        setError(
          'These dates are no longer available. Please pick a different range.',
        )
        return
      }
      setStep('payment')
    } catch (err) {
      console.error('Availability check failed:', err)
      setError(apiErrorMessage(err, 'Could not verify availability. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateDemoBooking = async () => {
    if (!checkIn || !checkOut) return

    setError('')
    setSubmitting(true)

    try {
      const created = await createBooking(property.id, checkIn, checkOut)
      setBooking(created)
      setStep('success')
    } catch (err) {
      console.error('Demo booking creation failed:', err)
      setError(apiErrorMessage(err, 'Could not create the demo booking. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const title =
    step === 'dates'
      ? 'Reserve This Property'
      : step === 'payment'
        ? 'Confirm Demo Booking'
        : 'Demo Booking Confirmed'

  const stepIndex = step === 'dates' ? 0 : step === 'payment' ? 1 : 2

  return (
    <IonModal
      isOpen
      onDidDismiss={onClose}
      breakpoints={[0, 1]}
      initialBreakpoint={1}
      className="awa-reserve-sheet"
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
          {step === 'payment' && (
            <IonButtons slot="start">
              <IonButton
                onClick={() => {
                  setStep('dates')
                  setError('')
                }}
                aria-label="Back to dates"
              >
                <IonIcon slot="icon-only" icon={chevronBack} />
              </IonButton>
            </IonButtons>
          )}
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose} aria-label="Close">
              <IonIcon slot="icon-only" icon={close} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <style>{sheetTapCss}</style>

        <div
          aria-hidden="true"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            margin: '0 0 14px',
          }}
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                display: 'inline-block',
                height: '6px',
                width: i === stepIndex ? '26px' : '8px',
                borderRadius: '999px',
                background:
                  i <= stepIndex
                    ? brandGradient
                    : 'var(--awa-border, #dae0e9)',
                transition: 'width 0.25s ease',
              }}
            />
          ))}
          {step !== 'success' && (
            <span
              style={{
                marginLeft: '6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--awa-text-muted, #64748b)',
              }}
            >
              Step {stepIndex + 1} of 3
            </span>
          )}
        </div>

        <p
          style={{
            color: 'var(--awa-text-muted)',
            fontSize: '14px',
            margin: '0 0 16px',
          }}
        >
          {property.name || 'Property'}
        </p>

        {step === 'dates' && (
          <>
            <SummaryCard>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <IonIcon
                  icon={locationOutline}
                  size="15"
                  style={{ color: 'var(--awa-brand, #2563eb)' }}
                />
                <span>{property.location || 'Location not specified'}</span>
                <span style={{ color: 'var(--awa-text-muted)' }}>·</span>
                <strong style={{ color: 'var(--ion-color-primary)' }}>
                  {formatPrice(nightlyRate)} / night
                </strong>
              </div>
            </SummaryCard>

            {loadingAvailability ? (
              <div style={{ textAlign: 'center', padding: '24px 0' }}>
                <IonSpinner />
                <p style={{ color: 'var(--awa-text-muted)', marginTop: 8 }}>
                  Loading availability...
                </p>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="awa-sheet-tap"
                  onClick={() => toggleField('checkIn')}
                  style={dateCardStyle(activeField === 'checkIn')}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: 'var(--awa-text-muted, #64748b)',
                        marginBottom: '4px',
                      }}
                    >
                      Check-in
                    </div>
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 600,
                        color: checkIn
                          ? 'var(--awa-text-primary, #0f172a)'
                          : 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {checkIn ? prettyDate(checkIn) : 'Select check-in date'}
                    </div>
                  </div>
                  <IonIcon
                    icon={calendarOutline}
                    size="22"
                    style={{ color: 'var(--awa-brand, #2563eb)', flexShrink: 0 }}
                  />
                </button>

                <button
                  type="button"
                  className="awa-sheet-tap"
                  onClick={() => toggleField('checkOut')}
                  disabled={!checkIn}
                  style={dateCardStyle(activeField === 'checkOut', !checkIn)}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: 'var(--awa-text-muted, #64748b)',
                        marginBottom: '4px',
                      }}
                    >
                      Check-out
                    </div>
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 600,
                        color: checkOut
                          ? 'var(--awa-text-primary, #0f172a)'
                          : 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {checkOut
                        ? prettyDate(checkOut)
                        : checkIn
                          ? 'Select check-out date'
                          : 'Select check-in first'}
                    </div>
                  </div>
                  <IonIcon
                    icon={calendarOutline}
                    size="22"
                    style={{
                      color: checkIn
                        ? 'var(--awa-brand, #2563eb)'
                        : 'var(--awa-text-muted, #64748b)',
                      flexShrink: 0,
                      opacity: checkIn ? 1 : 0.55,
                    }}
                  />
                </button>

                {activeField && (
                  <div
                    style={{
                      marginTop: '12px',
                      border: '1px solid var(--awa-border, #dae0e9)',
                      borderRadius: '16px',
                      overflow: 'hidden',
                      boxShadow: '0 4px 14px var(--awa-shadow-light, rgba(0, 0, 0, 0.04))',
                    }}
                  >
                    <IonDatetime
                      key={activeField}
                      presentation="date"
                      value={activeDateValue}
                      min={activeMin}
                      isDateEnabled={isDateEnabled}
                      onIonChange={onDateSelected}
                    />
                  </div>
                )}

                {blockedRanges.length > 0 && (
                  <div style={infoNoteStyle}>
                    <IonIcon
                      icon={informationCircle}
                      size="16"
                      style={{ flexShrink: 0, marginTop: '1px' }}
                    />
                    <span>
                      Some dates are already booked. Booked dates cannot be
                      selected.
                    </span>
                  </div>
                )}

                {nights > 0 && (
                  <div style={breakdownCardStyle}>
                    <div style={{ ...rowBetween, marginBottom: 8 }}>
                      <span>
                        {formatPrice(nightlyRate)} × {nights}{' '}
                        {nights === 1 ? 'night' : 'nights'}
                      </span>
                      <strong>{formatPrice(subtotal)}</strong>
                    </div>
                    <div
                      style={{
                        ...rowBetween,
                        borderTop: '1px solid #cfe2ff',
                        paddingTop: 8,
                        fontSize: 16,
                        fontWeight: 700,
                        color: 'var(--ion-color-primary)',
                      }}
                    >
                      <span>Total</span>
                      <span>{formatPrice(subtotal)}</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {error && (
              <div style={errorTextStyle} role="alert">
                {error}
              </div>
            )}
          </>
        )}

        {step === 'payment' && (
          <>
            <div
              id="demo-booking-notice"
              style={infoNoteStyle}
              role="status"
              aria-live="polite"
            >
              <IonIcon
                icon={warning}
                size="16"
                style={{ flexShrink: 0, marginTop: '1px' }}
                aria-hidden="true"
              />
              <span>
                <strong>Demo booking only.</strong> No payment is collected,
                processed, or charged.
              </span>
            </div>

            <SummaryCard>
              <div style={rowBetween}>
                <span style={{ color: 'var(--awa-text-muted)' }}>
                  {checkIn ? prettyDate(checkIn) : ''} →{' '}
                  {checkOut ? prettyDate(checkOut) : ''}
                </span>
                <strong>{nights} nights</strong>
              </div>
              <div
                style={{
                  ...rowBetween,
                  marginTop: 6,
                  fontSize: 16,
                  fontWeight: 700,
                  color: 'var(--ion-color-primary)',
                }}
              >
                <span>Demo total</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
            </SummaryCard>

            <div
              role="note"
              style={{
                padding: '14px 16px',
                borderRadius: '14px',
                border: '1px solid var(--awa-border, #dae0e9)',
                background: 'var(--awa-card-bg, #f8fafc)',
              }}
            >
              <strong>No payment details required</strong>
              <p
                style={{
                  margin: '6px 0 0',
                  color: 'var(--awa-text-muted)',
                  fontSize: 13,
                }}
              >
                This flow creates a demo reservation only. Do not enter card
                details.
              </p>
            </div>

            {error && (
              <div style={errorTextStyle} role="alert">
                {error}
              </div>
            )}
          </>
        )}

        {step === 'success' && booking && (
          <>
            <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
              <div
                style={{
                  width: '96px',
                  height: '96px',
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
              <h2 style={{ color: 'var(--ion-color-success)', marginTop: 8 }}>
                Demo Booking Confirmed
              </h2>
              <p style={{ color: 'var(--awa-text-muted)' }}>
                Your demo reservation was created. No payment was collected or
                processed.
              </p>
            </div>

            <SummaryCard>
              <div style={{ ...rowBetween, marginBottom: 8 }}>
                <span style={{ color: 'var(--awa-text-muted)' }}>
                  Demo reference
                </span>
                <strong style={{ fontFamily: 'monospace' }}>
                  {booking.payment_reference}
                </strong>
              </div>
              <div style={{ ...rowBetween, marginBottom: 8 }}>
                <span style={{ color: 'var(--awa-text-muted)' }}>Check-in</span>
                <strong>{prettyDate(booking.check_in)}</strong>
              </div>
              <div style={{ ...rowBetween, marginBottom: 8 }}>
                <span style={{ color: 'var(--awa-text-muted)' }}>Check-out</span>
                <strong>{prettyDate(booking.check_out)}</strong>
              </div>
              <div style={{ ...rowBetween, marginBottom: 8 }}>
                <span style={{ color: 'var(--awa-text-muted)' }}>Nights</span>
                <strong>{booking.nights}</strong>
              </div>
              <div
                style={{
                  ...rowBetween,
                  borderTop: '1px solid var(--awa-border-light, #ebeff3)',
                  paddingTop: 8,
                  fontSize: 16,
                  fontWeight: 700,
                  color: 'var(--ion-color-primary)',
                }}
              >
                <span>Demo total</span>
                <span>{formatPrice(booking.total_paid)}</span>
              </div>
            </SummaryCard>
          </>
        )}
      </IonContent>

      <IonFooter style={footerStyle}>
        {step === 'dates' && (
          <>
            <IonButton
              fill="clear"
              onClick={onClose}
              style={{
                margin: 0,
                fontWeight: 600,
                color: 'var(--awa-text-muted, #64748b)',
              }}
            >
              Cancel
            </IonButton>
            <IonButton
              style={primaryButtonStyle}
              onClick={() => void handleProceedToDemo()}
              disabled={!checkIn || !checkOut || nights < 1 || submitting}
            >
              {submitting ? 'Checking...' : 'Continue to Demo Confirmation →'}
            </IonButton>
          </>
        )}

        {step === 'payment' && (
          <>
            <IonButton
              fill="outline"
              disabled={submitting}
              onClick={() => {
                setStep('dates')
                setError('')
              }}
              style={
                {
                  margin: 0,
                  fontWeight: 600,
                  '--border-radius': '14px',
                  '--color': 'var(--awa-brand, #2563eb)',
                  '--border-color': 'var(--awa-brand, #2563eb)',
                } as CSSProperties
              }
            >
              Back
            </IonButton>
            <IonButton
              style={primaryButtonStyle}
              disabled={submitting}
              onClick={() => void handleCreateDemoBooking()}
              aria-label="Create demo reservation without payment"
              aria-describedby="demo-booking-notice"
            >
              {submitting ? 'Creating...' : 'Create Demo Reservation'}
            </IonButton>
          </>
        )}

        {step === 'success' && (
          <IonButton style={primaryButtonStyle} onClick={onClose}>
            Done
          </IonButton>
        )}
      </IonFooter>
    </IonModal>
  )
}

export default ReservationSheet