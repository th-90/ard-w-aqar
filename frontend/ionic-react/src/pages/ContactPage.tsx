import { useEffect } from 'react'
import type { CSSProperties } from 'react'
import { useLocation } from 'react-router-dom'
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
import { chevronBack, mailOutline } from 'ionicons/icons'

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
  margin: '0 0 12px',
  fontSize: '1.15rem',
  fontWeight: 800,
  letterSpacing: '-0.01em',
  lineHeight: 1.25,
  color: 'var(--awa-text-primary, #0f172a)',
}

type InfoCard = {
  label: string
  value?: string
  lines?: string[]
  href?: string
}

const contactInfo: InfoCard[] = [
  { label: 'Email', value: 'hello@awa.com', href: 'mailto:hello@awa.com' },
  { label: 'Phone', value: '+962-00-000-0000', href: 'tel:+962000000000' },
  { label: 'Office Hours', lines: ['Sunday – Thursday', '9:00 AM – 6:00 PM'] },
  { label: 'Office Address', lines: ['Amman, Jordan'] },
  {
    label: 'Response Time',
    lines: ['We typically respond within 24-48 hours on business days.'],
  },
]

const faqs: { q: string; a: string }[] = [
  {
    q: 'Is it free to list a property?',
    a: 'Yes — creating an account and listing your property on Ard w Aqar is completely free.',
  },
  {
    q: 'How do buyers contact me?',
    a: 'Buyers send messages through the platform directly to your account. You control all responses.',
  },
  {
    q: 'Do I need an agent?',
    a: 'No. Agents are entirely optional. You can manage your listing fully on your own.',
  },
  {
    q: 'How do I report a listing issue?',
    a: 'Email us and select "Technical Issue" — our team will follow up within 24 hours.',
  },
]

const ContactPage = () => {
  const router = useIonRouter()
  const location = useLocation()

  const handleBack = () => {
    if (router.canGoBack()) {
      router.goBack()
    } else {
      router.push('/tabs/home', 'forward', 'replace')
    }
  }

  useEffect(() => {
    if (location.hash === '#faq-section') {
      const timer = setTimeout(() => {
        document.getElementById('faq-section')?.scrollIntoView({ behavior: 'smooth' })
      }, 150)
      return () => clearTimeout(timer)
    }
  }, [location])

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={handleBack} aria-label="Back">
              <IonIcon slot="icon-only" icon={chevronBack} />
            </IonButton>
          </IonButtons>
          <IonTitle style={{ fontWeight: 800 }}>Contact</IonTitle>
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
          {/* Intro */}
          <div style={{ ...cardStyle, marginBottom: 14 }}>
            <span style={kickerStyle}>We&apos;re here to help</span>
            <h1 style={{ ...headingStyle, marginBottom: 6 }}>
              Contact{' '}
              <span style={{ color: 'var(--awa-brand, #2563eb)' }}>Ard W Aqar</span>
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: '0.92rem',
                lineHeight: 1.65,
                color: 'var(--awa-text-muted, #64748b)',
              }}
            >
              Questions about a listing, your account, or the platform? We&apos;re
              here to help.
            </p>
            <IonButton
              expand="block"
              className="aa-btn-primary aa-btn-lg"
              href="mailto:hello@awa.com"
              style={{ margin: '16px 0 0' }}
            >
              <IonIcon slot="start" icon={mailOutline} />
              Email Us
            </IonButton>
          </div>

          {/* Contact info */}
          <section style={cardStyle}>
            <span style={kickerStyle}>Reach us</span>
            <h2 style={headingStyle}>Other Ways to Reach Us</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {contactInfo.map((info) => (
                <div
                  key={info.label}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: '1px solid var(--awa-border-light, #ebeff3)',
                    background: 'var(--awa-surface-muted, #f8fafc)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                      color: 'var(--awa-brand, #2563eb)',
                      marginBottom: 4,
                    }}
                  >
                    {info.label}
                  </div>
                  {info.href ? (
                    <a
                      href={info.href}
                      style={{
                        fontSize: '0.95rem',
                        fontWeight: 600,
                        color: 'var(--awa-text-primary, #0f172a)',
                        textDecoration: 'none',
                      }}
                    >
                      {info.value}
                    </a>
                  ) : (
                    <div
                      style={{
                        fontSize: '0.9rem',
                        lineHeight: 1.55,
                        color: 'var(--awa-text-muted, #64748b)',
                      }}
                    >
                      {info.lines?.map((line) => (
                        <div key={line}>{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* FAQ */}
          <section id="faq-section" style={{ ...cardStyle, marginBottom: 0 }}>
            <span style={kickerStyle}>Support</span>
            <h2 style={headingStyle}>FAQ</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {faqs.map((faq) => (
                <div
                  key={faq.q}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: '1px solid var(--awa-border-light, #ebeff3)',
                    background: 'var(--awa-surface-muted, #f8fafc)',
                  }}
                >
                  <h3
                    style={{
                      margin: '0 0 4px',
                      fontSize: 14,
                      fontWeight: 700,
                      color: 'var(--awa-text-primary, #0f172a)',
                    }}
                  >
                    {faq.q}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '12.5px',
                      lineHeight: 1.55,
                      color: 'var(--awa-text-muted, #64748b)',
                    }}
                  >
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </IonContent>
    </IonPage>
  )
}

export default ContactPage
