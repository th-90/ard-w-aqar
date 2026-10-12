import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'
import {
  addCircleOutline,
  businessOutline,
  cameraOutline,
  checkmarkCircle,
  chevronForward,
  close,
  createOutline,
  heart,
  heartOutline,
  lockClosedOutline,
  logOut,
  person,
  sparkles,
  walletOutline,
} from 'ionicons/icons'
import { useAuth } from '../context/AuthContext'
import { useFavourites } from '../context/FavouritesContext'
import type { User } from '../types'
import { getMyBookings, type Booking } from '../services/bookingService'
import { updateMyProfile } from '../services/userService'
import RatingSheet, {
  type RatingSheetBooking,
} from '../components/RatingSheet'
import BookingCardDetails from '../components/BookingCardDetails'
import EmailVerificationBanner from '../components/EmailVerificationBanner'
import Footer from '../components/Footer'
import { formatPrice } from '../utils/property'

type UserWithMeta = User & {
  created_at?: string
  phone_number?: string
  country?: string
  show_email_publicly?: boolean
  show_phone_publicly?: boolean
}

const BRAND_GRADIENT = 'linear-gradient(135deg, #2563eb, #6366f1)'

const glowShadow =
  '0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px rgba(37, 99, 235, 0.06)'

function formatMemberSince(value: string): string | null {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function initialsOf(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'A'
  const words = trimmed.split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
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

function bookingListing(b: Booking): { name?: string; location?: string; primary_photo_url?: string } {
  const listing = (b.listing ?? {}) as Record<string, unknown>
  return {
    name: typeof listing.name === 'string' ? listing.name : undefined,
    location: typeof listing.location === 'string' ? listing.location : undefined,
    primary_photo_url:
      typeof listing.primary_photo_url === 'string' ? listing.primary_photo_url : undefined,
  }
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

interface EditProfileSheetProps {
  open: boolean
  onClose: () => void
  user: UserWithMeta | null
  onSaved: () => void
}

function EditProfileSheet({ open, onClose, user, onSaved }: EditProfileSheetProps) {
  const [firstName, setFirstName] = useState(user?.first_name ?? '')
  const [lastName, setLastName] = useState(user?.last_name ?? '')
  const [phone, setPhone] = useState(user?.phone_number ?? user?.phone ?? '')
  const [country, setCountry] = useState(user?.country ?? '')
  const [showEmailPublicly, setShowEmailPublicly] = useState(user?.show_email_publicly ?? false)
  const [showPhonePublicly, setShowPhonePublicly] = useState(user?.show_phone_publicly ?? false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!open) return
    setFirstName(user?.first_name ?? '')
    setLastName(user?.last_name ?? '')
    setPhone(user?.phone_number ?? user?.phone ?? '')
    setCountry(user?.country ?? '')
    setShowEmailPublicly(user?.show_email_publicly ?? false)
    setShowPhonePublicly(user?.show_phone_publicly ?? false)
    setError('')
    setSaving(false)
    setSaved(false)
  }, [open, user])

  const canSave =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    phone.trim().length > 0 &&
    country.trim().length > 0 &&
    !saving &&
    !saved

  async function handleSave() {
    if (!canSave) return
    setSaving(true)
    setError('')
    try {
      await updateMyProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone_number: phone.trim(),
        country: country.trim(),
        show_email_publicly: showEmailPublicly,
        show_phone_publicly: showPhonePublicly,
      })
      setSaved(true)
      onSaved()
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status
      const message = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message
      setError(
        status === 422
          ? message || 'Please check your details and try again.'
          : message || 'Failed to update profile.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <IonModal
      isOpen={open}
      onDidDismiss={() => {
        if (!saving) onClose()
      }}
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
          <IonTitle style={{ fontWeight: 800 }}>Edit Profile</IonTitle>
          <IonButtons slot="end">
            <IonButton
              onClick={onClose}
              disabled={saving}
              aria-label="Close"
            >
              <IonIcon slot="icon-only" icon={close} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        {saved ? (
          <div style={{ textAlign: 'center', padding: '32px 0 16px' }}>
            <div
              style={{
                width: 88,
                height: 88,
                borderRadius: '50%',
                margin: '0 auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(34, 197, 94, 0.12)',
                boxShadow: '0 10px 28px rgba(34, 197, 94, 0.15)',
              }}
            >
              <IonIcon icon={checkmarkCircle} size="56" color="success" />
            </div>
            <h2 style={{ color: 'var(--ion-color-success)', marginTop: 14 }}>
              Profile updated!
            </h2>
            <IonButton
              expand="block"
              onClick={onClose}
              style={{
                marginTop: 20,
                height: '50px',
                fontWeight: 600,
                '--border-radius': '16px',
              } as CSSProperties}
            >
              Done
            </IonButton>
          </div>
        ) : (
          <div>
            <p style={{ color: 'var(--awa-text-muted)', fontSize: 13, margin: '0 0 18px' }}>
              Update your basic information.
            </p>

            <IonItem
              style={{
                '--border-radius': '14px',
                '--background': 'var(--awa-card-bg, #f8fafc)',
                '--border-color': 'var(--awa-border, #dae0e9)',
                marginBottom: '10px',
              } as CSSProperties}
            >
              <IonLabel position="stacked">First name</IonLabel>
              <IonInput
                placeholder="First name"
                value={firstName}
                disabled={saving}
                onIonInput={(e) => setFirstName(String(e.detail.value ?? ''))}
              />
            </IonItem>

            <IonItem
              style={{
                '--border-radius': '14px',
                '--background': 'var(--awa-card-bg, #f8fafc)',
                '--border-color': 'var(--awa-border, #dae0e9)',
                marginBottom: '10px',
              } as CSSProperties}
            >
              <IonLabel position="stacked">Last name</IonLabel>
              <IonInput
                placeholder="Last name"
                value={lastName}
                disabled={saving}
                onIonInput={(e) => setLastName(String(e.detail.value ?? ''))}
              />
            </IonItem>

            <IonItem
              style={{
                '--border-radius': '14px',
                '--background': 'var(--awa-card-bg, #f8fafc)',
                '--border-color': 'var(--awa-border, #dae0e9)',
                marginBottom: '10px',
              } as CSSProperties}
            >
              <IonLabel position="stacked">Phone number</IonLabel>
              <IonInput
                inputmode="tel"
                placeholder="+962 7X XXX XXXX"
                value={phone}
                disabled={saving}
                onIonInput={(e) => setPhone(String(e.detail.value ?? ''))}
              />
            </IonItem>

            <IonItem
              style={{
                '--border-radius': '14px',
                '--background': 'var(--awa-card-bg, #f8fafc)',
                '--border-color': 'var(--awa-border, #dae0e9)',
              } as CSSProperties}
            >
              <IonLabel position="stacked">Country</IonLabel>
              <IonInput
                placeholder="Country"
                value={country}
                disabled={saving}
                onIonInput={(e) => setCountry(String(e.detail.value ?? ''))}
              />
            </IonItem>

            <div style={{ marginTop: 18, marginBottom: 4 }}>
              <p style={{ color: 'var(--awa-text-muted)', fontSize: 13, margin: '0 0 8px' }}>
                Contact visibility — choose what other signed-in users can see on your
                public profile. Both are off by default.
              </p>

              <IonItem
                style={{
                  '--border-radius': '14px',
                  '--background': 'var(--awa-card-bg, #f8fafc)',
                  '--border-color': 'var(--awa-border, #dae0e9)',
                  marginBottom: '10px',
                } as CSSProperties}
              >
                <IonLabel>Show my email on my public profile</IonLabel>
                <IonToggle
                  checked={showEmailPublicly}
                  disabled={saving}
                  onIonChange={(e) => setShowEmailPublicly(e.detail.checked)}
                />
              </IonItem>

              <IonItem
                style={{
                  '--border-radius': '14px',
                  '--background': 'var(--awa-card-bg, #f8fafc)',
                  '--border-color': 'var(--awa-border, #dae0e9)',
                } as CSSProperties}
              >
                <IonLabel>Show my phone number on my public profile</IonLabel>
                <IonToggle
                  checked={showPhonePublicly}
                  disabled={saving}
                  onIonChange={(e) => setShowPhonePublicly(e.detail.checked)}
                />
              </IonItem>
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  color: 'var(--ion-color-danger)',
                  fontSize: 13,
                  margin: '12px 0 0',
                }}
              >
                {error}
              </div>
            )}

            <div style={{ marginTop: 20 }}>
              <IonButton
                expand="block"
                disabled={!canSave}
                onClick={() => void handleSave()}
                style={{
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
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </IonButton>
            </div>
          </div>
        )}
      </IonContent>
    </IonModal>
  )
}

const AccountPage = () => {
  const { user, logout, refresh } = useAuth()
  const { favouriteIds } = useFavourites()
  const router = useIonRouter()

  const [bookings, setBookings] = useState<Booking[]>([])
  const [bookingsLoading, setBookingsLoading] = useState(true)
  const [bookingsError, setBookingsError] = useState('')
  const [editProfileOpen, setEditProfileOpen] = useState(false)
  const [ratingBooking, setRatingBooking] = useState<RatingSheetBooking | null>(null)
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null)

  const profileUser = (user as UserWithMeta | null) ?? null
  const createdAt = profileUser?.created_at
  const memberSince = createdAt ? formatMemberSince(createdAt) : null

  const fullName =
    [user?.first_name, user?.last_name].filter(Boolean).join(' ') ||
    user?.email ||
    'My Account'

  const role = user?.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : null

  const isHost = user?.role === 'host'

  const favouritesCount = Object.values(favouriteIds).reduce(
    (sum, ids) => sum + ids.length,
    0,
  )

  const loadBookings = useCallback(async () => {
    setBookingsLoading(true)
    setBookingsError('')
    try {
      const res = await getMyBookings({ per_page: 50 })
      setBookings(Array.isArray(res.data) ? res.data : [])
    } catch {
      setBookingsError('Could not load your bookings.')
      setBookings([])
    } finally {
      setBookingsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBookings()
  }, [loadBookings])

  async function handleSignOut() {
    try {
      await logout()
    } finally {
      router.push('/login', 'forward', 'replace')
    }
  }

  async function handleProfileSaved() {
    await refresh()
  }

  const tiles: { icon: string; tint: CSSProperties; value: string | number; label: string }[] = [
    {
      icon: heartOutline,
      tint: { background: 'rgba(236, 72, 153, 0.1)', color: '#db2777' },
      value: favouritesCount,
      label: 'Favourites',
    },
    {
      icon: sparkles,
      tint: { background: 'rgba(37, 99, 235, 0.1)', color: 'var(--awa-brand, #2563eb)' },
      value: role ?? (user?.is_agent ? 'Agent' : 'Member'),
      label: 'Role',
    },
    {
      icon: person,
      tint: { background: 'rgba(100, 116, 139, 0.12)', color: '#475569' },
      value: user?.has_listings ? 'Active' : 'None',
      label: 'Listings',
    },
  ]

  const avatar = (): ReactNode => {
    if (user?.profile_picture_url) {
      return (
        <div style={avatarRingStyle}>
          <img
            src={user.profile_picture_url}
            alt={fullName}
            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
          />
        </div>
      )
    }
    return (
      <div style={avatarFallbackStyle}>
        <span style={{ color: '#ffffff', fontSize: 30, fontWeight: 800, letterSpacing: '0.02em' }}>
          {initialsOf(fullName)}
        </span>
      </div>
    )
  }

  return (
    <IonPage>
      <style>{`
        .awa-account-action:active { transform: scale(0.985); }
        .awa-account-action { transition: transform 0.12s ease; }
        .awa-account-tile:active { transform: scale(0.97); }
        .awa-account-tile { transition: transform 0.12s ease; }
      `}</style>

      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonTitle style={{ fontWeight: 800 }}>My Account</IonTitle>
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
          <EmailVerificationBanner />
          <div className="awa-card" style={{ ...headerCardStyle, boxShadow: glowShadow }}>
            <div style={{ position: 'relative', width: 96, height: 96, margin: '0 auto 14px' }}>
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
              <div style={{ position: 'relative', width: '100%', height: '100%' }}>{avatar()}</div>
            </div>

            <div
              style={{
                fontSize: '1.25rem',
                fontWeight: 800,
                color: 'var(--awa-text-primary, #0f172a)',
                textAlign: 'center',
              }}
            >
              {fullName}
            </div>

            {user?.email && (
              <div
                style={{
                  marginTop: 6,
                  color: 'var(--awa-text-muted, #64748b)',
                  fontSize: '0.92rem',
                  textAlign: 'center',
                }}
              >
                {user.email}
              </div>
            )}

            {memberSince && (
              <div
                style={{
                  marginTop: 4,
                  color: 'var(--awa-text-muted, #64748b)',
                  fontSize: '0.82rem',
                  textAlign: 'center',
                }}
              >
                Member since {memberSince}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, margin: '14px 0 20px' }}>
            {tiles.map((tile) => (
              <div
                key={tile.label}
                className="awa-account-tile awa-card"
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  padding: '14px 8px',
                  borderRadius: 18,
                  boxShadow: glowShadow,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...tile.tint,
                  }}
                >
                  <IonIcon icon={tile.icon} size="20" aria-hidden="true" />
                </div>
                <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--awa-text-primary, #0f172a)' }}>
                  {tile.value}
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--awa-text-muted, #64748b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {tile.label}
                </span>
              </div>
            ))}
          </div>

          {/* ========================= My Bookings ========================= */}
          <section className="awa-card" style={{ padding: 16, marginBottom: 20, borderRadius: 18, boxShadow: glowShadow }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: 'var(--awa-brand, #2563eb)',
                }}
              >
                <IonIcon icon={walletOutline} size="20" aria-hidden="true" />
              </div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--awa-text-primary, #0f172a)' }}>
                My Bookings
              </h2>
            </div>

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
              Demo bookings only. No payment is collected or processed.
            </div>

            {bookingsLoading ? (
              <div style={{ textAlign: 'center', padding: '24px 0' }}>
                <IonSpinner name="crescent" />
                <p style={{ color: 'var(--awa-text-muted)', marginTop: 8, fontSize: 13 }}>
                  Loading bookings...
                </p>
              </div>
            ) : bookingsError ? (
              <div style={{ textAlign: 'center', color: 'var(--ion-color-danger)', fontSize: 13, padding: '24px 0' }}>
                {bookingsError}
              </div>
            ) : bookings.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 0' }}>
                <IonIcon icon={walletOutline} size="40" style={{ color: 'var(--awa-text-muted, #64748b)' }} aria-hidden="true" />
                <p style={{ margin: '10px 0 0', fontWeight: 700, color: 'var(--awa-text-primary, #0f172a)' }}>
                  No bookings yet
                </p>
                <p style={{ margin: '4px 0 0', color: 'var(--awa-text-muted)', fontSize: 13 }}>
                  Browse short-term rentals and make your first reservation.
                </p>
              </div>
            ) : (
              <div>
                {bookings.map((booking) => {
                  const listing = bookingListing(booking)
                  const tone = statusTone(booking.status)
                  return (
                    <div
                      key={booking.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedBooking(booking)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedBooking(booking)
                        }
                      }}
                      aria-label={`View booking for ${
                        listing.name || 'this listing'
                      } · ${tone.label}`}
                      className="awa-tap"
                      style={{
                        border: '1px solid var(--awa-border-light, #ebeff3)',
                        borderRadius: 14,
                        padding: 12,
                        marginBottom: 10,
                        background: 'var(--awa-card-bg, #ffffff)',
                        cursor: 'pointer',
                        outline: 'none',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--awa-text-primary, #0f172a)' }}>
                            {listing.name || 'Listing'}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--awa-text-muted, #64748b)', marginTop: 2 }}>
                            {formatDate(booking.check_in)} → {formatDate(booking.check_out)}
                            {listing.location ? ` · ${listing.location}` : ''}
                          </div>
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

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 10,
                          gap: 10,
                        }}
                      >
                        <div style={{ fontSize: 13, color: 'var(--awa-text-muted, #64748b)' }}>
                          <strong style={{ color: 'var(--awa-text-primary, #0f172a)' }}>
                            Demo total {formatPrice(booking.total_paid)}
                          </strong>{' '}
                          · {booking.nights} {booking.nights === 1 ? 'night' : 'nights'}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {booking.status === 'completed' && (
                            <IonButton
                              size="small"
                              className="aa-btn-primary aa-btn-sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                setRatingBooking({
                                  id: booking.id,
                                  listing: (booking.listing ?? {}) as Record<string, unknown>,
                                } as RatingSheetBooking)
                              }}
                            >
                              Rate your stay
                            </IonButton>
                          )}
                          <IonIcon
                            icon={chevronForward}
                            size="14"
                            style={{
                              color: 'var(--awa-border, #dae0e9)',
                              flexShrink: 0,
                            }}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* ========================= Account actions ========================= */}
          <IonList inset style={{ background: 'transparent' }}>
            <IonItem
              button
              detail
              className="awa-account-action"
              onClick={() => setEditProfileOpen(true)}
              style={actionItemStyle}
            >
              <div slot="start" style={actionIconTint(createOutline, 'rgba(37, 99, 235, 0.1)', 'var(--awa-brand, #2563eb)')} />
              <IonLabel>
                <span style={{ fontWeight: 700 }}>Edit Profile</span>
              </IonLabel>
            </IonItem>

            <IonItem button={false} detail={false} style={disabledItemStyle} disabled>
              <div slot="start" style={actionIconTint(cameraOutline, 'rgba(100, 116, 139, 0.12)', '#475569')} />
              <IonLabel>
                <span style={{ fontWeight: 700 }}>Change Photo</span>
                <p style={comingSoonSubtext}>Coming soon</p>
              </IonLabel>
            </IonItem>

            <IonItem button={false} detail={false} style={disabledItemStyle} disabled>
              <div slot="start" style={actionIconTint(lockClosedOutline, 'rgba(100, 116, 139, 0.12)', '#475569')} />
              <IonLabel>
                <span style={{ fontWeight: 700 }}>Password</span>
                <p style={comingSoonSubtext}>
                  Password changes not available yet. Coming soon.
                </p>
              </IonLabel>
            </IonItem>
          </IonList>

          {/* ========================= Host dashboard (hosts only) ========================= */}
          {isHost ? (
            <IonList inset style={{ background: 'transparent', marginTop: 0 }}>
              <div style={groupHeaderStyle}>Host Dashboard</div>

              <IonItem button={false} detail={false} style={disabledItemStyle} disabled>
                <div slot="start" style={actionIconTint(businessOutline, 'rgba(100, 116, 139, 0.12)', '#475569')} />
                <IonLabel>
                  <span style={{ fontWeight: 700 }}>My Properties</span>
                  <p style={comingSoonSubtext}>Coming soon</p>
                </IonLabel>
              </IonItem>

              <IonItem button={false} detail={false} style={disabledItemStyle} disabled>
                <div slot="start" style={actionIconTint(addCircleOutline, 'rgba(100, 116, 139, 0.12)', '#475569')} />
                <IonLabel>
                  <span style={{ fontWeight: 700 }}>Add Property</span>
                  <p style={comingSoonSubtext}>Coming soon</p>
                </IonLabel>
              </IonItem>

              <IonItem
                button
                detail
                className="awa-account-action"
                onClick={() => router.push('/host-bookings', 'forward')}
                style={actionItemStyle}
              >
                <div slot="start" style={actionIconTint(walletOutline, 'rgba(37, 99, 235, 0.1)', 'var(--awa-brand, #2563eb)')} />
                <IonLabel>
                  <span style={{ fontWeight: 700 }}>My Host Bookings</span>
                </IonLabel>
              </IonItem>
            </IonList>
          ) : (
            <IonList inset style={{ background: 'transparent', marginTop: 0 }}>
              <div style={groupHeaderStyle}>Host Dashboard</div>

              <IonItem button={false} detail={false} style={disabledItemStyle} disabled>
                <div slot="start" style={actionIconTint(businessOutline, 'rgba(100, 116, 139, 0.12)', '#475569')} />
                <IonLabel>
                  <span style={{ fontWeight: 700 }}>Become a Host</span>
                  <p style={{ ...comingSoonSubtext, maxWidth: 260 }}>
                    Host tools are coming soon on mobile.
                  </p>
                </IonLabel>
              </IonItem>
            </IonList>
          )}

          {/* ========================= Existing actions ========================= */}
          <IonList inset style={{ background: 'transparent', marginTop: 0 }}>
            <IonItem
              button
              detail
              className="awa-account-action"
              onClick={() => router.push('/tabs/favourites', 'forward')}
              style={actionItemStyle}
            >
              <div slot="start" style={actionIconTint(heart, 'rgba(236, 72, 153, 0.1)', '#db2777')} />
              <IonLabel>
                <span style={{ fontWeight: 700 }}>My Favourites</span>
              </IonLabel>
            </IonItem>

            {user?.id != null && (
              <IonItem
                button
                detail
                className="awa-account-action"
                onClick={() => router.push(`/profile/${user.id}`, 'forward')}
                style={actionGapStyle}
              >
                <div slot="start" style={actionIconTint(person, 'rgba(37, 99, 235, 0.1)', 'var(--awa-brand, #2563eb)')} />
                <IonLabel>
                  <span style={{ fontWeight: 700 }}>My Public Profile</span>
                </IonLabel>
              </IonItem>
            )}

            <IonItem
              button
              detail={false}
              className="awa-account-action"
              onClick={handleSignOut}
              style={{ ...actionGapStyle, '--min-height': '54px' } as CSSProperties}
            >
              <div slot="start" style={actionIconTint(logOut, 'rgba(239, 68, 68, 0.1)', 'var(--ion-color-danger)')} />
              <IonLabel>
                <span style={{ fontWeight: 700, color: 'var(--ion-color-danger)' }}>Sign Out</span>
              </IonLabel>
            </IonItem>
          </IonList>
        </div>

        <Footer />
      </IonContent>

      <EditProfileSheet
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        user={profileUser}
        onSaved={() => void handleProfileSaved()}
      />

      <RatingSheet
        open={ratingBooking !== null}
        booking={ratingBooking}
        onClose={() => setRatingBooking(null)}
        onSubmitted={() => void loadBookings()}
      />

      <BookingCardDetails
        open={selectedBooking !== null}
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onRate={(b) =>
          setRatingBooking({
            id: b.id,
            listing: (b.listing ?? {}) as Record<string, unknown>,
          } as RatingSheetBooking)
        }
      />
    </IonPage>
  )
}

const headerCardStyle: CSSProperties = {
  padding: '26px 16px 24px',
  borderRadius: 20,
  textAlign: 'center',
  marginBottom: 0,
}

const avatarRingStyle: CSSProperties = {
  width: '100%',
  height: '100%',
  borderRadius: '50%',
  overflow: 'hidden',
  background: '#fff',
  border: '3px solid #ffffff',
}

const avatarFallbackStyle: CSSProperties = {
  width: '100%',
  height: '100%',
  borderRadius: '50%',
  background: BRAND_GRADIENT,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const groupHeaderStyle: CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: 'var(--awa-text-muted, #64748b)',
  padding: '10px 4px 8px',
}

const comingSoonSubtext = {
  margin: '2px 0 0',
  fontSize: 12,
  color: 'var(--awa-text-muted, #64748b)',
} as CSSProperties

const actionItemStyle = {
  '--padding-start': '14px',
  '--padding-end': '6px',
  '--inner-padding-end': '6px',
  '--border-radius': '16px',
  '--background': '#ffffff',
  borderRadius: 16,
  boxShadow: glowShadow,
  border: '1px solid var(--awa-border-light, #ebeff3)',
  '--min-height': '56px',
} as CSSProperties

const actionGapStyle = {
  ...actionItemStyle,
  marginTop: 10,
} as CSSProperties

const disabledItemStyle = {
  ...actionGapStyle,
  opacity: 0.55,
} as CSSProperties

const actionIconTint = (_icon: string, background: string, color: string): CSSProperties => ({
  width: 36,
  height: 36,
  borderRadius: 12,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background,
  color,
})

export default AccountPage