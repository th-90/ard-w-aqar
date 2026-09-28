import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react'
import { calendarOutline, lockClosedOutline, walletOutline } from 'ionicons/icons'
import { useAuth } from '../context/AuthContext'
import EmptyState from '../components/EmptyState'
import Footer from '../components/Footer'
import { getHostBookings, type Booking } from '../services/bookingService'
import { formatPrice } from '../utils/property'

const glowShadow =
  '0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px rgba(37, 99, 235, 0.06)'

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

function bookingListing(b: Booking): { name?: string; location?: string } {
  const listing = (b.listing ?? {}) as Record<string, unknown>
  return {
    name: typeof listing.name === 'string' ? listing.name : undefined,
    location: typeof listing.location === 'string' ? listing.location : undefined,
  }
}

function renterOf(b: Booking): { name?: string } {
  const renter = (b.renter ?? {}) as Record<string, unknown>
  const first = typeof renter.first_name === 'string' ? renter.first_name : ''
  const last = typeof renter.last_name === 'string' ? renter.last_name : ''
  return { name: [first, last].filter(Boolean).join(' ') || undefined }
}

function statusTone(status: string): { bg: string; color: string; label: string } {
  switch (status) {
    case 'completed':
      return { bg: 'rgba(34, 197, 94, 0.12)', color: '#16a34a', label: 'Completed' }
    case 'confirmed':
      return { bg: 'rgba(37, 99, 235, 0.12)', color: '#2563eb', label: 'Confirmed' }
    case 'pending':
      return { bg: 'rgba(255, 193, 7, 0.18)', color: '#b45309', label: 'Pending' }
    case 'cancelled':
      return { bg: 'rgba(100, 116, 139, 0.14)', color: '#64748b', label: 'Cancelled' }
    default:
      return { bg: 'rgba(100, 116, 139, 0.14)', color: '#64748b', label: status || 'Unknown' }
  }
}

const HostBookingsPage = () => {
  const { user } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const isHost = user?.role === 'host'

  useEffect(() => {
    if (!isHost) return
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const res = await getHostBookings({ per_page: 50 })
        if (active) setBookings(Array.isArray(res.data) ? res.data : [])
      } catch {
        if (active) {
          setError('Could not load your host bookings.')
          setBookings([])
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [isHost])

  return (
    <IonPage>
      <style>{`
        .awa-host-booking-row { transition: transform 0.12s ease; }
        .awa-host-booking-row:active { transform: scale(0.985); }
      `}</style>

      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tabs/account" />
          </IonButtons>
          <IonTitle style={{ fontWeight: 800 }}>Host Bookings</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent
        style={
          {
            '--padding-bottom': 'calc(80px + env(safe-area-inset-bottom))',
          } as CSSProperties
        }
      >
        <div style={{ padding: '12px 16px 40px', maxWidth: 560, margin: '0 auto' }}>
          {isHost && !loading && !error && bookings.length > 0 && (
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
              Demo bookings only. No payment or host payout is processed.
            </div>
          )}
          {!isHost ? (
            <>
              <EmptyState
                icon={lockClosedOutline}
                title="Hosts Only"
                message="Host bookings are available to verified hosts."
              />
              <Footer />
            </>
          ) : loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 64 }}>
              <IonSpinner name="crescent" />
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', color: 'var(--ion-color-danger)', fontSize: 13, padding: '24px 0' }}>
              {error}
            </div>
          ) : bookings.length === 0 ? (
            <>
              <EmptyState
                icon={calendarOutline}
                title="No bookings yet"
                message="When guests book your short-term rentals, their reservations will appear here."
              />
              <Footer />
            </>
          ) : (
            <div>
              {bookings.map((booking) => {
                const listing = bookingListing(booking)
                const renter = renterOf(booking)
                const tone = statusTone(booking.status)
                return (
                  <div
                    key={booking.id}
                    className="awa-host-booking-row"
                    style={{
                      border: '1px solid var(--awa-border-light, #ebeff3)',
                      borderRadius: 14,
                      padding: 12,
                      marginBottom: 10,
                      background: 'var(--awa-card-bg, #ffffff)',
                      boxShadow: glowShadow,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--awa-text-primary, #0f172a)' }}>
                          {listing.name || 'Listing'}
                        </div>
                        {listing.location && (
                          <div style={{ fontSize: 12, color: 'var(--awa-text-muted, #64748b)', marginTop: 2 }}>
                            {listing.location}
                          </div>
                        )}
                        {renter.name && (
                          <div style={{ fontSize: 12, color: 'var(--awa-text-muted, #64748b)', marginTop: 2 }}>
                            Booked by{' '}
                            <strong style={{ color: 'var(--awa-text-primary, #0f172a)' }}>{renter.name}</strong>
                          </div>
                        )}
                      </div>
                      <span
                        style={{
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          padding: '3px 10px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: tone.bg,
                          color: tone.color,
                          textTransform: 'capitalize',
                        }}
                      >
                        {tone.label}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--awa-text-muted, #64748b)', marginTop: 8 }}>
                      {formatDate(booking.check_in)} → {formatDate(booking.check_out)} ·{' '}
                      {booking.nights} {booking.nights === 1 ? 'night' : 'nights'}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: 8,
                        gap: 10,
                      }}
                    >
                      <div style={{ fontSize: 13, color: 'var(--awa-text-muted, #64748b)' }}>
                        <strong style={{ color: 'var(--awa-text-primary, #0f172a)' }}>
                          {formatPrice(booking.total_paid)}
                        </strong>
                        <span style={{ marginLeft: 8 }}>
                          Demo payout{' '}
                          <strong style={{ color: '#16a34a' }}>
                            {formatPrice(booking.host_payout)}
                          </strong>
                        </span>
                      </div>
                      <IonIcon
                        icon={walletOutline}
                        size="16"
                        style={{ color: 'var(--awa-border, #dae0e9)', flexShrink: 0 }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                )
              })}
              <Footer />
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  )
}

export default HostBookingsPage