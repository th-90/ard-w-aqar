import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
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
import { arrowBack } from 'ionicons/icons'
import { useAuth } from '../context/AuthContext'

const LoginPage = () => {
  const { login } = useAuth()
  const router = useIonRouter()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await login(email, password)

      // SECURITY: Only allow relative paths to prevent open redirect attacks.
      const params = new URLSearchParams(location.search)
      let redirect = params.get('redirect')
      if (redirect && !redirect.startsWith('/')) {
        redirect = null
      }

      router.push(redirect || '/tabs/account', 'forward')
    } catch (err) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Login failed. Please check your email or password.',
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
            <div className="awa-auth-brand" style={{ textAlign: 'center', marginBottom: 22 }}>
              <p style={{ margin: '0 0 6px' }}>Welcome Back to</p>
              <h1 style={{ fontSize: 30 }}>
                <span style={{ color: 'var(--awa-brand, #2563eb)' }}>Ard </span>
                <span style={{ color: 'var(--awa-text-primary, #0f172a)' }}>W</span>
                <span style={{ color: 'var(--awa-brand, #2563eb)' }}> Aqar</span>
              </h1>
              <p style={{ margin: '10px 0 0', fontSize: '0.9rem', lineHeight: 1.5 }}>
                Sign in to manage your listings and dashboard.
              </p>
            </div>

            <form onSubmit={handleLogin}>
              <div className="awa-field">
                <IonInput
                  id="login-email"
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

              <div className="awa-field">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 2,
                  }}
                >
                  <IonButton
                    fill="clear"
                    size="small"
                    className="aa-btn-ghost"
                    style={{ minHeight: 32, margin: 0, fontWeight: 700 }}
                    onClick={() => router.push('/forgot-password', 'forward')}
                  >
                    Forgot password?
                  </IonButton>
                </div>
                <IonInput
                  id="login-password"
                  name="password"
                  type="password"
                  label="Password"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="Enter your password"
                  autocomplete="current-password"
                  value={password}
                  required
                  onIonInput={(e) => setPassword((e.detail.value as string) ?? '')}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  style={{
                    margin: '2px 0 14px',
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.18)',
                    color: 'var(--ion-color-danger)',
                    fontSize: '0.9rem',
                    lineHeight: 1.5,
                  }}
                >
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
                    &nbsp;Logging in...
                  </>
                ) : (
                  'Log In'
                )}
              </IonButton>
            </form>

            <p
              style={{
                textAlign: 'center',
                margin: '22px 0 0',
                color: 'var(--awa-text-muted, #64748b)',
                fontSize: '0.95rem',
              }}
            >
              Don&apos;t have an account?{' '}
              <IonButton
                fill="clear"
                size="small"
                className="aa-btn-ghost"
                style={{
                  minHeight: 40,
                  verticalAlign: 'middle',
                  fontWeight: 700,
                }}
                onClick={() => router.push('/signup', 'forward')}
              >
                Sign Up
              </IonButton>
            </p>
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

export default LoginPage