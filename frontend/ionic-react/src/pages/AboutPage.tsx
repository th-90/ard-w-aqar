import type { CSSProperties } from 'react'
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react'
import { chevronBack } from 'ionicons/icons'

const glowShadow =
  '0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px rgba(37, 99, 235, 0.06)'

const cardStyle: CSSProperties = {
  background: 'var(--awa-card-bg, #ffffff)',
  border: '1px solid var(--awa-border-light, #ebeff3)',
  borderRadius: 18,
  padding: '18px 16px',
  boxShadow: glowShadow,
  marginBottom: 14,
}

const kickerStyle: CSSProperties = {
  display: 'block',
  color: 'var(--awa-brand, #2563eb)',
  fontSize: '0.66rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.16em',
  marginBottom: 5,
}

const headingStyle: CSSProperties = {
  margin: '0 0 10px',
  fontSize: '1.15rem',
  fontWeight: 800,
  letterSpacing: '-0.01em',
  lineHeight: 1.25,
  color: 'var(--awa-text-primary, #0f172a)',
}

const bodyStyle: CSSProperties = {
  margin: '0 0 10px',
  fontSize: '0.92rem',
  lineHeight: 1.65,
  color: 'var(--awa-text-muted, #64748b)',
}

type Value = { num: string; title: string; copy: string }

const values: Value[] = [
  {
    num: '01',
    title: 'Transparency',
    copy: 'Every listing shows exactly who the owner is. No hidden fees, no anonymous intermediaries.',
  },
  {
    num: '02',
    title: 'Direct Access',
    copy: 'Buyers contact sellers directly through the platform. Conversations happen in real time.',
  },
  {
    num: '03',
    title: 'Owner Control',
    copy: 'Sellers set their own price, manage their own listings, and decide who they talk to.',
  },
  {
    num: '04',
    title: 'Professional Option',
    copy: 'For those who want expert support, licensed agents are available as an optional add-on.',
  },
]

const AboutPage = () => {
  const router = useIonRouter()

  const handleBack = () => {
    if (router.canGoBack()) {
      router.goBack()
    } else {
      router.push('/tabs/home', 'forward', 'replace')
    }
  }

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={handleBack} aria-label="Back">
              <IonIcon slot="icon-only" icon={chevronBack} />
            </IonButton>
          </IonButtons>
          <IonTitle style={{ fontWeight: 800 }}>About</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <div
          style={{
            padding: '8px 16px calc(40px + var(--ion-safe-area-bottom, 0px))',
            maxWidth: 560,
            margin: '0 auto',
          }}
        >
          {/* Hero */}
          <div
            style={{
              ...cardStyle,
              background: 'var(--awa-brand-gradient, linear-gradient(135deg, #2563eb, #6366f1))',
              border: 'none',
              padding: '24px 18px',
              boxShadow: '0 14px 34px rgba(37, 99, 235, 0.3)',
            }}
          >
            <h1
              style={{
                margin: '0 0 8px',
                fontFamily: 'var(--awa-font-mono, monospace)',
                textTransform: 'uppercase',
                fontSize: '1.45rem',
                fontWeight: 800,
                lineHeight: 1.15,
                color: '#ffffff',
              }}
            >
              About{' '}
              <span style={{ color: '#e0e7ff' }}>Ard W Aqar</span>
            </h1>
            <p style={{ ...bodyStyle, margin: 0, color: 'rgba(255, 255, 255, 0.9)' }}>
              A platform built on transparency, direct ownership, and trust —
              connecting real people with real property.
            </p>
          </div>

          {/* Mission */}
          <section style={cardStyle}>
            <span style={kickerStyle}>Our mission</span>
            <h2 style={headingStyle}>Real Estate Without the Runaround</h2>
            <p style={bodyStyle}>
              Ard w Aqar was built on a simple idea: property owners should be
              able to list their own homes, and buyers should be able to reach
              them directly — without layers of commission, gatekeeping, or
              delay.
            </p>
            <p style={{ ...bodyStyle, margin: 0, fontWeight: 600, color: 'var(--awa-text-primary, #0f172a)' }}>
              We provide the platform. You own the process.
            </p>
          </section>

          {/* Values */}
          <section style={cardStyle}>
            <span style={kickerStyle}>What we stand for</span>
            <h2 style={headingStyle}>Our Values</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {values.map((value) => (
                <div
                  key={value.num}
                  style={{
                    display: 'flex',
                    gap: 12,
                    padding: '12px',
                    borderRadius: 14,
                    border: '1px solid var(--awa-border-light, #ebeff3)',
                    background: 'var(--awa-surface-muted, #f8fafc)',
                  }}
                >
                  <span
                    style={{
                      flex: '0 0 34px',
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'rgba(37, 99, 235, 0.1)',
                      color: 'var(--awa-brand, #2563eb)',
                      fontFamily: 'var(--awa-font-mono, monospace)',
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    {value.num}
                  </span>
                  <div>
                    <h3
                      style={{
                        margin: '0 0 3px',
                        fontSize: 14,
                        fontWeight: 700,
                        color: 'var(--awa-text-primary, #0f172a)',
                      }}
                    >
                      {value.title}
                    </h3>
                    <p style={{ ...bodyStyle, margin: 0, fontSize: '12.5px' }}>
                      {value.copy}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Story */}
          <section style={cardStyle}>
            <span style={kickerStyle}>Our story</span>
            <h2 style={headingStyle}>Where It Started</h2>
            <p style={bodyStyle}>
              Ard w Aqar started after one too many real estate transactions
              that felt opaque, slow, and unnecessarily expensive. The question
              was simple: why can&apos;t a property owner just post their
              listing, set a price, and talk to interested buyers directly?
            </p>
            <p style={bodyStyle}>
              The answer was that no platform made it easy enough. So we built
              one.
            </p>
            <p style={{ ...bodyStyle, margin: 0 }}>
              Since launch, thousands of sellers have listed properties on Ard w
              Aqar — reaching verified buyers without paying the traditional
              commission structure. Buyers get direct access to owners, real
              answers, and faster decisions.
            </p>
          </section>

          {/* CTA */}
          <section
            style={{
              ...cardStyle,
              background: 'var(--awa-brand-gradient, linear-gradient(135deg, #2563eb, #6366f1))',
              border: 'none',
              textAlign: 'center',
              padding: '26px 18px',
              boxShadow: '0 14px 34px rgba(37, 99, 235, 0.3)',
              marginBottom: 0,
            }}
          >
            <h2
              style={{
                margin: '0 0 8px',
                color: '#ffffff',
                fontSize: '1.15rem',
                fontWeight: 800,
              }}
            >
              Ready to Join Ard w Aqar?
            </h2>
            <p
              style={{
                ...bodyStyle,
                margin: '0 auto 16px',
                maxWidth: 320,
                color: 'rgba(255, 255, 255, 0.9)',
              }}
            >
              List your property or start browsing verified listings today.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <IonButton
                expand="block"
                onClick={() => router.push('/signup', 'forward')}
                style={{
                  '--border-radius': '14px',
                  '--background': '#ffffff',
                  '--background-activated': '#eef2ff',
                  '--background-hover': '#eef2ff',
                  '--color': 'var(--awa-brand, #2563eb)',
                  '--box-shadow': '0 10px 24px rgba(15, 23, 42, 0.25)',
                  fontWeight: 700,
                  margin: 0,
                }}
              >
                Create Free Account
              </IonButton>
              <IonButton
                expand="block"
                fill="outline"
                onClick={() => router.push('/contact', 'forward')}
                style={{
                  '--border-radius': '14px',
                  '--border-color': 'rgba(255, 255, 255, 0.85)',
                  '--color': '#ffffff',
                  fontWeight: 700,
                  margin: 0,
                }}
              >
                Get in Touch
              </IonButton>
            </div>
            <p
              style={{
                margin: '16px 0 0',
                color: 'rgba(255, 255, 255, 0.85)',
                fontSize: 13,
              }}
            >
              Already have an account?{' '}
              <span
                onClick={() => router.push('/login', 'forward')}
                style={{ color: '#ffffff', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}
              >
                Sign In
              </span>
            </p>
          </section>
        </div>
      </IonContent>
    </IonPage>
  )
}

export default AboutPage
