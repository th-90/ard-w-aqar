import { useState } from 'react'
import type { CSSProperties } from 'react'
import { IonButton, IonIcon, IonSpinner } from '@ionic/react'
import { close, mailOpenOutline, refreshOutline } from 'ionicons/icons'
import { useAuth } from '../context/AuthContext'
import { requestEmailVerificationLink } from '../services/authService'

const DISMISS_KEY = 'awa_email_verification_dismissed_for'

/**
 * Nudge-only email verification notice. Nothing is gated behind it, so
 * accounts created before verification existed are never locked out.
 */
const EmailVerificationBanner = () => {
  const { user, refresh } = useAuth()

  const email = user?.email || ''
  const [dismissedFor, setDismissedFor] = useState(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) || ''
    } catch {
      return ''
    }
  })
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  if (!email || user?.email_verified !== false || dismissedFor === email) {
    return null
  }

  async function handleResend() {
    setError('')
    setSending(true)

    try {
      await requestEmailVerificationLink()
      setSent(true)
    } catch (err) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Unable to send the verification link. Please try again.',
      )
    } finally {
      setSending(false)
    }
  }

  function handleDismiss() {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, email)
    } catch {
      // Ignore storage failures — dismissal is best-effort.
    }
    setDismissedFor(email)
  }

  return (
    <div role="status" style={bannerStyle}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <IonIcon icon={mailOpenOutline} style={{ fontSize: 20, flexShrink: 0 }} />
        <div style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
          {sent ? (
            <span>
              Verification link sent to <strong>{email}</strong>. Open it to
              confirm your address.
            </span>
          ) : (
            <span>
              Please verify your email address (<strong>{email}</strong>) to
              keep your account secure.
            </span>
          )}
        </div>
      </div>

      {error && (
        <div style={{ marginTop: 8, color: 'var(--ion-color-danger)', fontSize: '0.82rem' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        {sent ? (
          <IonButton
            size="small"
            fill="clear"
            className="aa-btn-ghost"
            onClick={async () => {
              setSent(false)
              await refresh()
            }}
          >
            <IonIcon icon={refreshOutline} slot="start" style={{ fontSize: 16 }} />
            I have verified it
          </IonButton>
        ) : (
          <IonButton
            size="small"
            className="aa-btn-soft"
            disabled={sending}
            onClick={handleResend}
          >
            {sending ? (
              <>
                <IonSpinner name="crescent" style={{ marginRight: 6 }} />
                Sending...
              </>
            ) : (
              'Resend Link'
            )}
          </IonButton>
        )}

        <IonButton size="small" fill="clear" className="aa-btn-ghost" onClick={handleDismiss}>
          <IonIcon icon={close} slot="start" style={{ fontSize: 16 }} />
          Dismiss
        </IonButton>
      </div>
    </div>
  )
}

const bannerStyle: CSSProperties = {
  margin: '0 0 16px',
  padding: '14px',
  borderRadius: 16,
  background: 'var(--awa-tint-primary, rgba(37, 99, 235, 0.07))',
  border: '1px solid var(--awa-brand, #2563eb)',
}

export default EmailVerificationBanner
