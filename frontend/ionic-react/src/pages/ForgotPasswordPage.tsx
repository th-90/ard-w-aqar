import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'
import { arrowBack, mailOpenOutline } from 'ionicons/icons'
import { requestPasswordReset } from '../services/authService'

const ForgotPasswordPage = () => {
  const router = useIonRouter()

  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await requestPasswordReset(email)
      setSent(true)
    } catch (err) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Unable to send the reset link. Please try again.',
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
              <h1 style={{ fontSize: 26 }}>Reset Your Password</h1>
              <p style={{ margin: '10px 0 0', fontSize: '0.9rem', lineHeight: 1.5 }}>
                Enter the email address linked to your account and we will send
                you a link to choose a new password.
              </p>
            </div>

            {sent ? (
              <div role="status" style={successBoxStyle}>
                <IonIcon
                  icon={mailOpenOutline}
                  style={{ fontSize: 22, verticalAlign: 'middle', marginRight: 8 }}
                />
                <span>
                  If an account matches that email, a password reset link has
                  been sent. Please check your inbox and spam folder.
                </span>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="awa-field">
                  <IonInput
                    id="forgot-email"
                    name="email"
                    type="email"
                    label="Email"
                    labelPlacement="stacked"
                    fill="outline"
                    placeholder="hello@awa.com"
                    autocomplete="email"
                    inputmode="email"
                    value={email}
                    required
                    onIonInput={(e) => setEmail((e.detail.value as string) ?? '')}
                  />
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
                      &nbsp;Sending...
                    </>
                  ) : (
                    'Send Reset Link'
                  )}
                </IonButton>
              </form>
            )}

            <div style={{ textAlign: 'center', marginTop: 20 }}>
              <IonButton
                fill="clear"
                size="small"
                className="aa-btn-ghost"
                onClick={() => router.push('/login', 'back')}
              >
                Back to Log In
              </IonButton>
            </div>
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

export default ForgotPasswordPage
