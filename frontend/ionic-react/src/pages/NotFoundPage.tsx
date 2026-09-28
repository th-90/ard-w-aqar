import type { CSSProperties } from 'react'
import {
  IonButton,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'

const pageBackground: CSSProperties = {
  ['--background' as string]:
    'radial-gradient(1200px 560px at 50% -10%, rgba(37, 99, 235, 0.08), transparent 60%), linear-gradient(180deg, #fbfcff 0%, var(--awa-page-bg, #f2f4f8) 100%)',
}

const NotFoundPage = () => {
  const router = useIonRouter()

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar style={{ background: 'transparent' }}>
          <IonTitle
            style={{
              fontFamily: 'var(--awa-font-mono, monospace)',
              textTransform: 'uppercase',
              fontWeight: 800,
              fontSize: '1.1rem',
            }}
          >
            <span style={{ color: 'var(--awa-brand, #2563eb)' }}>Ard </span>
            <span style={{ color: 'var(--awa-text-primary, #0f172a)' }}>W</span>
            <span style={{ color: 'var(--awa-brand, #2563eb)' }}> Aqar</span>
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent style={pageBackground}>
        <div
          style={{
            minHeight: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: '40px 24px calc(48px + var(--ion-safe-area-bottom, 0px))',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--awa-font-mono, monospace)',
              fontWeight: 800,
              fontSize: '5.5rem',
              lineHeight: 1,
              letterSpacing: '-0.03em',
              background: 'var(--awa-brand-gradient, linear-gradient(135deg, #2563eb, #6366f1))',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            404
          </div>

          <h1
            style={{
              margin: '18px 0 8px',
              fontSize: '1.35rem',
              fontWeight: 800,
              color: 'var(--awa-text-primary, #0f172a)',
            }}
          >
            Page not found
          </h1>

          <p
            style={{
              margin: '0 auto 26px',
              maxWidth: 320,
              fontSize: '0.95rem',
              lineHeight: 1.6,
              color: 'var(--awa-text-muted, #64748b)',
            }}
          >
            The page you&apos;re looking for doesn&apos;t exist or has been moved.
            Let&apos;s get you back on track.
          </p>

          <div
            style={{
              width: 64,
              height: 4,
              borderRadius: 999,
              background:
                'linear-gradient(90deg, rgba(37, 99, 235, 0.6), rgba(99, 102, 241, 0.2))',
              marginBottom: 28,
            }}
            aria-hidden="true"
          />

          <IonButton
            expand="block"
            onClick={() => router.push('/tabs/home', 'forward', 'replace')}
            style={{
              maxWidth: 280,
              '--min-height': '50px',
              '--border-radius': '14px',
              '--background': 'linear-gradient(135deg, #2563eb, #6366f1)',
              '--background-activated': 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
              '--background-hover': 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
              '--color': '#ffffff',
              '--box-shadow': '0 8px 24px rgba(37, 99, 235, 0.35)',
              fontWeight: 700,
              fontSize: '1rem',
            }}
          >
            Back to Home
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  )
}

export default NotFoundPage
