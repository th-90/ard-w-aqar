import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import {
  IonButton,
  IonButtons,
  IonCheckbox,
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

interface SignupForm {
  first_name: string
  middle_name: string
  last_name: string
  phone_number: string
  country: string
  email: string
  password: string
  password_confirmation: string
}

const EMPTY_FORM: SignupForm = {
  first_name: '',
  middle_name: '',
  last_name: '',
  phone_number: '',
  country: '',
  email: '',
  password: '',
  password_confirmation: '',
}

const SignupPage = () => {
  const { register } = useAuth()
  const router = useIonRouter()

  const [formData, setFormData] = useState<SignupForm>(EMPTY_FORM)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const redirectTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (redirectTimer.current !== null) {
        window.clearTimeout(redirectTimer.current)
      }
    }
  }, [])

  function setField(name: keyof SignupForm, value: string) {
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const pw = formData.password
  const passwordRules = [
    { label: 'At least 8 characters', ok: pw.length >= 8 },
    {
      label: 'Include uppercase and lowercase letters',
      ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    },
    { label: 'Include at least one number', ok: /\d/.test(pw) },
    {
      label: 'Include at least one special character (e.g., !@#$%^&*)',
      ok: /[^A-Za-z0-9]/.test(pw),
    },
  ]

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!agreed) {
      setError('Please agree to the Terms of Service and Privacy Policy.')
      return
    }

    if (formData.password !== formData.password_confirmation) {
      setError('Passwords do not match.')
      return
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setSubmitting(true)

    try {
      await register({ ...formData })
      setSuccess('Account created successfully! Please log in.')
      setFormData(EMPTY_FORM)
      setAgreed(false)

      redirectTimer.current = window.setTimeout(() => {
        router.push('/login', 'forward')
      }, 2000)
    } catch (err) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Registration failed. Please try again.',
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
            <div className="awa-auth-brand" style={{ textAlign: 'center', marginBottom: 20 }}>
              <p style={{ margin: 0 }}>Get started</p>
              <h1 style={{ fontSize: 26 }}>
                <span style={{ color: 'var(--awa-brand, #2563eb)' }}>Ard </span>
                <span style={{ color: 'var(--awa-text-primary, #0f172a)' }}>W</span>
                <span style={{ color: 'var(--awa-brand, #2563eb)' }}> Aqar</span>
              </h1>
              <p style={{ margin: '8px 0 0', fontSize: '0.9rem', lineHeight: 1.5 }}>
                Create your free account to start your real estate journey.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="awa-field">
                <IonInput
                  id="signup-first-name"
                  name="first_name"
                  type="text"
                  label="First Name"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="John"
                  autocomplete="given-name"
                  value={formData.first_name}
                  required
                  onIonInput={(e) => setField('first_name', (e.detail.value as string) ?? '')}
                />
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-middle-name"
                  name="middle_name"
                  type="text"
                  label="Middle Name"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="Optional"
                  value={formData.middle_name}
                  onIonInput={(e) => setField('middle_name', (e.detail.value as string) ?? '')}
                />
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-last-name"
                  name="last_name"
                  type="text"
                  label="Last Name"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="Smith"
                  autocomplete="family-name"
                  value={formData.last_name}
                  required
                  onIonInput={(e) => setField('last_name', (e.detail.value as string) ?? '')}
                />
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-phone"
                  name="phone_number"
                  type="tel"
                  label="Phone Number"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="+962 7X XXX XXXX"
                  autocomplete="tel"
                  inputmode="tel"
                  value={formData.phone_number}
                  required
                  onIonInput={(e) => setField('phone_number', (e.detail.value as string) ?? '')}
                />
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-country"
                  name="country"
                  type="text"
                  label="Country"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="Jordan"
                  autocomplete="country-name"
                  value={formData.country}
                  required
                  onIonInput={(e) => setField('country', (e.detail.value as string) ?? '')}
                />
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-email"
                  name="email"
                  type="email"
                  label="Email Address"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="hello@awa.com"
                  autocomplete="email"
                  inputmode="email"
                  value={formData.email}
                  required
                  onIonInput={(e) => setField('email', (e.detail.value as string) ?? '')}
                />
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-password"
                  name="password"
                  type="password"
                  label="Password"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="Min 8 characters"
                  autocomplete="new-password"
                  value={formData.password}
                  required
                  onIonInput={(e) => setField('password', (e.detail.value as string) ?? '')}
                />
              </div>

              <div
                aria-label="Password requirements"
                style={{
                  padding: '2px 2px 4px',
                  margin: '0 0 4px',
                  listStyle: 'none',
                  fontSize: '0.78rem',
                  lineHeight: 1.7,
                }}
              >
                {passwordRules.map((rule) => (
                  <div
                    key={rule.label}
                    style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        fontWeight: 700,
                        color: rule.ok
                          ? 'var(--ion-color-success, #16a34a)'
                          : 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {rule.ok ? '✓' : '○'}
                    </span>
                    <span
                      style={{
                        color: rule.ok
                          ? 'var(--ion-color-success, #16a34a)'
                          : 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {rule.label}
                    </span>
                  </div>
                ))}
              </div>

              <div className="awa-field">
                <IonInput
                  id="signup-password-confirmation"
                  name="password_confirmation"
                  type="password"
                  label="Confirm Password"
                  labelPlacement="stacked"
                  fill="outline"
                  placeholder="Confirm your password"
                  autocomplete="new-password"
                  value={formData.password_confirmation}
                  required
                  onIonInput={(e) =>
                    setField('password_confirmation', (e.detail.value as string) ?? '')
                  }
                />
              </div>

              <label
                htmlFor="signup-terms"
                onClick={() => setAgreed((v) => !v)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  margin: '4px 2px 14px',
                  cursor: 'pointer',
                  fontSize: '0.92rem',
                  lineHeight: 1.5,
                  color: 'var(--awa-text-primary, #0f172a)',
                }}
              >
                <IonCheckbox
                  id="signup-terms"
                  name="terms"
                  aria-label="I agree to the Terms of Service and Privacy Policy"
                  checked={agreed}
                  required
                  onClick={(e) => e.stopPropagation()}
                  onIonChange={(e) => setAgreed(e.detail.checked)}
                  style={
                    {
                      '--border-radius': '6px',
                      '--border-width': '2px',
                      marginTop: 2,
                    } as CSSProperties
                  }
                />
                <span>
                  I agree to the{' '}
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                    }}
                    style={{
                      color: 'var(--awa-brand, #2563eb)',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Terms of Service
                  </a>{' '}
                  and{' '}
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                    }}
                    style={{
                      color: 'var(--awa-brand, #2563eb)',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Privacy Policy
                  </a>
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  style={{
                    margin: '0 0 14px',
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

              {success && (
                <div
                  role="status"
                  style={{
                    margin: '0 0 14px',
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'rgba(34, 197, 94, 0.12)',
                    border: '1px solid rgba(34, 197, 94, 0.18)',
                    color: 'var(--ion-color-success)',
                    fontSize: '0.9rem',
                    lineHeight: 1.5,
                  }}
                >
                  {success}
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
                    &nbsp;Creating Account...
                  </>
                ) : (
                  'Create Account'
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
              Already have an account?{' '}
              <IonButton
                fill="clear"
                size="small"
                className="aa-btn-ghost"
                style={{ minHeight: 40, verticalAlign: 'middle', fontWeight: 700 }}
                onClick={() => router.push('/login', 'forward')}
              >
                Sign In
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

export default SignupPage