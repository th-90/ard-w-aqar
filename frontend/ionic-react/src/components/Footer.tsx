import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'

const footerLink: CSSProperties = {
  fontSize: '13px',
  fontWeight: 600,
  color: 'var(--awa-text-muted, #64748b)',
  textDecoration: 'none',
}

const footerMuted: CSSProperties = {
  ...footerLink,
  opacity: 0.75,
  cursor: 'default',
}

const Footer = () => {
  return (
    <div
      className="awa-footer"
      role="contentinfo"
      style={{
        marginTop: 28,
        padding:
          '24px 16px calc(28px + 56px + env(safe-area-inset-bottom, 0px))',
        background: 'var(--awa-highlight-bg, rgba(37, 99, 235, 0.1))',
        borderTop: '1px solid var(--awa-border-light, #ebeff3)',
      }}
    >
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div
          style={{
            fontFamily: 'var(--awa-font-mono, monospace)',
            textTransform: 'uppercase',
            letterSpacing: '0.01em',
            lineHeight: 1,
            fontWeight: 800,
            fontSize: '1.05rem',
          }}
        >
          <span style={{ color: 'var(--awa-brand, #2563eb)' }}>Ard </span>
          <span style={{ color: 'var(--awa-text-primary, #0f172a)' }}>W</span>
          <span style={{ color: 'var(--awa-brand, #2563eb)' }}> Aqar</span>
        </div>

        <p
          style={{
            margin: '12px 0 0',
            maxWidth: 300,
            color: 'var(--awa-text-muted, #64748b)',
            fontSize: '13px',
            lineHeight: 1.65,
          }}
        >
          Precision real estate for buyers and sellers. Verified listings.
          Direct contact. Transparent process.
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px 18px',
            marginTop: 16,
          }}
        >
          <Link to="/about" style={footerLink}>
            About Us
          </Link>
          <Link to="/contact" style={footerLink}>
            Contact Us
          </Link>
          <Link to="/contact#faq-section" style={footerLink}>
            FAQ
          </Link>
          <span style={footerMuted} aria-disabled="true">
            Privacy Policy
          </span>
          <span style={footerMuted} aria-disabled="true">
            Terms of Service
          </span>
        </div>

        <div
          style={{
            marginTop: 18,
            paddingTop: 16,
            borderTop: '1px solid var(--awa-border, #dae0e9)',
          }}
        >
          <p
            style={{
              margin: 0,
              fontFamily: 'var(--awa-font-mono, monospace)',
              fontSize: '11.5px',
              color: 'var(--awa-text-muted, #64748b)',
            }}
          >
            All rights reserved 2026. Tarek Haddadin
          </p>
        </div>
      </div>
    </div>
  )
}

export default Footer
