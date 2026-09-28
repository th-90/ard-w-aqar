import type { CSSProperties } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'
import { arrowBack, checkmarkCircle, closeCircle } from 'ionicons/icons'
import { useSearchParams } from 'react-router-dom'

const VerifyEmailPage = () => {
  const router = useIonRouter()
  const [searchParams] = useSearchParams()

  const verified = (searchParams.get('status') || 'invalid') === 'verified'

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
          <div className="awa-auth-card" style={{ textAlign: 'center' }}>
            <div style={{ marginBottom: 18 }}>
              <IonIcon
                icon={verified ? checkmarkCircle : closeCircle}
                style={{
                  fontSize: 54,
                  color: verified ? '#16a34a' : 'var(--ion-color-danger)',
                }}
              />
            </div>

            <div className="awa-auth-brand" style={{ marginBottom: 16 }}>
              <h1 style={{ fontSize: 26 }}>Email Verification</h1>
            </div>

            <div role="status" style={verified ? successBoxStyle : errorBoxStyle}>
              {verified
                ? 'Your email address has been verified. You can now use all account features with confidence.'
                : 'This verification link is invalid or has expired. Verification links can only be used once. If your account still needs verification, log in and request a fresh link from your account page.'}
            </div>

            <IonButton
              expand="block"
              size="large"
              className="aa-btn-primary"
              style={{ marginTop: 18 }}
              onClick={() => router.push('/tabs/account', 'forward')}
            >
              Go to Account
            </IonButton>

            <div style={{ marginTop: 12 }}>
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
  padding: '14px',
  borderRadius: 14,
  background: 'rgba(239, 68, 68, 0.1)',
  border: '1px solid rgba(239, 68, 68, 0.18)',
  color: 'var(--ion-color-danger)',
  fontSize: '0.9rem',
  lineHeight: 1.5,
  textAlign: 'left',
}

const successBoxStyle: CSSProperties = {
  padding: '14px',
  borderRadius: 14,
  background: 'rgba(34, 197, 94, 0.1)',
  border: '1px solid rgba(34, 197, 94, 0.22)',
  color: '#15803d',
  fontSize: '0.9rem',
  lineHeight: 1.5,
  textAlign: 'left',
}

export default VerifyEmailPage
