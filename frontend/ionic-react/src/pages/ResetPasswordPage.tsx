import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonNote,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'
import { arrowBack } from 'ionicons/icons'
import { useSearchParams } from 'react-router-dom'
import { resetPassword } from '../services/authService'

type FieldErrors = {
  password?: string[]
  password_confirmation?: string[]
}

const ResetPasswordPage = () => {
  const router = useIonRouter()
  const [searchParams] = useSearchParams()

  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // The backend validates the signed link and forwards these values here.
  // `status=ready` means the token and email are present; `invalid` means the
  // link was already used, expired, or tampered with.
  const token = searchParams.get('token') || ''
  const email = searchParams.get('email') || ''
  const linkStatus = searchParams.get('status') || 'invalid'
  const linkUsable = linkStatus === 'ready' && token !== '' && email !== ''

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setFieldErrors({})
    setSubmitting(true)

    if (password !== passwordConfirmation) {
      setFieldErrors({ password_confirmation: ['Passwords do not match.'] })
      setSubmitting(false)
      return
    }

    try {
      await resetPassword({ token, email, password, passwordConfirmation })
      setDone(true)
    } catch (err) {
      const data = (err as { response?: { data?: { message?: string; errors?: FieldErrors } } })
        ?.response?.data
      setFieldErrors(data?.errors || {})
      setError(
        data?.message ||
          'Unable to reset the password. Please request a new link.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar style={{ background: 'transparent' }}>
          <IonButtons slot="start">
            <IonButton aria-label="Go back" onClick={() => router.goBack()}>
              <IonIcon icon={arrowBack} slot="start" />
            </IonButton>
          </IonButtons>
          <IonTitle />
        </IonToolbar>
      </IonHeader>

      <IonContent style={contentStyle}>
        <div style={pageScrollStyle}>
          <div className="awa-auth-card">
            <div className="awa-auth-brand" style={{ marginBottom: 20 }}>
              <h1 style={{ fontSize: 26 }}>Choose a New Password</h1>
            </div>

            {done ? (
              <>
                <div role="status" style={successBoxStyle}>
                  Your password has been reset. For your security, all other
                  devices have been signed out. Please log in again.
                </div>
                <IonButton
                  expand="block"
                  size="large"
                  className="aa-btn-primary"
                  style={{ marginTop: 16 }}
                  onClick={() => router.push('/login', 'forward')}
                >
                  Go to Log In
                </IonButton>
              </>
            ) : !linkUsable ? (
              <>
                <div role="alert" style={errorBoxStyle}>
                  This password reset link is invalid or has expired. Reset
                  links can only be used once and expire shortly after they are
                  issued.
                </div>
                <IonButton
                  expand="block"
                  size="large"
                  className="aa-btn-primary"
                  style={{ marginTop: 16 }}
                  onClick={() => router.push('/forgot-password', 'forward')}
                >
                  Request a New Link
                </IonButton>
              </>
            ) : (
              <>
                <p
                  style={{
                    margin: '0 0 18px',
                    fontSize: '0.9rem',
                    lineHeight: 1.5,
                    color: 'var(--awa-text-muted, #64748b)',
                    wordBreak: 'break-word',
                  }}
                >
                  Choose a new password for <strong>{email}</strong>.
                </p>

                <form onSubmit={handleSubmit}>
                  <div className="awa-field">
                    <IonInput
                      id="reset-password"
                      name="password"
                      type="password"
                      label="New Password"
                      labelPlacement="stacked"
                      fill="outline"
                      placeholder="At least 8 characters"
                      autocomplete="new-password"
                      value={password}
                      required
                      onIonInput={(e) => setPassword((e.detail.value as string) ?? '')}
                    />
                    <IonNote style={{ display: 'block', marginTop: 6 }}>
                      Must include upper and lower case letters, a number, and a
                      symbol.
                    </IonNote>
                    {fieldErrors.password && (
                      <div style={fieldErrorStyle}>{fieldErrors.password[0]}</div>
                    )}
                  </div>

                  <div className="awa-field">
                    <IonInput
                      id="reset-password-confirmation"
                      name="password_confirmation"
                      type="password"
                      label="Confirm New Password"
                      labelPlacement="stacked"
                      fill="outline"
                      placeholder="Re-enter your new password"
                      autocomplete="new-password"
                      value={passwordConfirmation}
                      required
                      onIonInput={(e) =>
                        setPasswordConfirmation((e.detail.value as string) ?? '')
                      }
                    />
                    {fieldErrors.password_confirmation && (
                      <div style={fieldErrorStyle}>
                        {fieldErrors.password_confirmation[0]}
                      </div>
                    )}
                  </div>

                  {error && (
                    <div role="alert" style={errorBoxStyle}>
                      {error}
                    </div>
                  )}

                  <IonButton
                    type="submit"
                    expand="block"
                    size="large"
                    className="aa-btn-primary"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <IonSpinner name="crescent" />
                        &nbsp;Updating...
                      </>
                    ) : (
                      'Update Password'
                    )}
                  </IonButton>
                </form>
              </>
            )}
          </div>
        </div>
      </IonContent>
    </IonPage>
  )
}

const contentStyle: CSSProperties = {
  ['--background' as string]: 'var(--awa-page-bg, #f2f4f8)',
}

const pageScrollStyle: CSSProperties = {
  padding: '8px 20px calc(48px + var(--ion-safe-area-bottom))',
  maxWidth: 480,
  margin: '0 auto',
}

const errorBoxStyle: CSSProperties = {
  margin: '2px 0 14px',
  padding: '12px 14px',
  borderRadius: 14,
  background: 'rgba(239, 68, 68, 0.1)',
  border: '1px solid rgba(239, 68, 68, 0.18)',
  color: 'var(--ion-color-danger)',
  fontSize: '0.9rem',
  lineHeight: 1.5,
}

const successBoxStyle: CSSProperties = {
  padding: '14px',
  borderRadius: 14,
  background: 'rgba(34, 197, 94, 0.1)',
  border: '1px solid rgba(34, 197, 94, 0.22)',
  color: '#15803d',
  fontSize: '0.9rem',
  lineHeight: 1.5,
}

const fieldErrorStyle: CSSProperties = {
  marginTop: 6,
  color: 'var(--ion-color-danger)',
  fontSize: '0.8rem',
}

export default ResetPasswordPage
