import type { CSSProperties } from 'react'
import { IonIcon } from '@ionic/react'
import { fileTrayOutline } from 'ionicons/icons'

export interface EmptyStateProps {
  icon?: string
  title: string
  message?: string
}

export function EmptyState({ icon = fileTrayOutline, title, message }: EmptyStateProps) {
  return (
    <div className="empty-state" style={containerStyle}>
      <div style={iconWrapStyle}>
        <IonIcon icon={icon} size="40" aria-hidden="true" />
      </div>
      <h2 style={titleStyle}>{title}</h2>
      {message && <p style={messageStyle}>{message}</p>}
    </div>
  )
}

const containerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  padding: '44px 24px',
  margin: 16,
  border: '1.5px dashed var(--awa-border, #dae0e9)',
  borderRadius: 20,
  background: 'rgba(255, 255, 255, 0.6)',
}

const iconWrapStyle: CSSProperties = {
  width: 76,
  height: 76,
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background:
    'linear-gradient(135deg, rgba(37, 99, 235, 0.12), rgba(99, 102, 241, 0.14))',
  color: 'var(--awa-brand, #2563eb)',
}

const titleStyle: CSSProperties = {
  margin: '18px 0 6px',
  fontSize: '1.05rem',
  fontWeight: 700,
  color: 'var(--awa-text-primary, #0f172a)',
}

const messageStyle: CSSProperties = {
  margin: 0,
  color: 'var(--awa-text-muted, #64748b)',
  fontSize: '0.9rem',
  lineHeight: 1.6,
  maxWidth: 280,
}

export default EmptyState