import type { ReactNode } from 'react'
import { Button } from './Button'

export type FeedbackKind = 'loading' | 'empty' | 'error' | 'forbidden' | 'notFound' | 'overload'

export type FeedbackStateProps = {
  kind: FeedbackKind
  title: string
  message: string
  action?: {
    label: string
    onClick: () => void
    disabled?: boolean
  }
  children?: ReactNode
}

const art: Partial<Record<FeedbackKind, string>> = {
  empty: '/img/cat-empty-search.svg',
  notFound: '/img/cat-empty-search.svg',
}

export function FeedbackState({ kind, title, message, action, children }: FeedbackStateProps) {
  const isAlert = kind === 'error' || kind === 'forbidden' || kind === 'notFound' || kind === 'overload'
  return (
    <section role={isAlert ? 'alert' : 'status'} aria-live={isAlert ? 'assertive' : 'polite'} data-kind={kind} className="feedback panel">
      {kind === 'loading' && <span className="spinner text-[var(--brand)]" aria-hidden="true" />}
      {art[kind] && <img src={art[kind]} alt="" className="feedback-art" />}
      {isAlert && !art[kind] && <span className={`feedback-dot ${kind === 'overload' ? 'warn' : ''}`} aria-hidden="true">!</span>}
      <p className="feedback-title">{title}</p>
      <p className="feedback-text">{message}</p>
      {children}
      {action && (
        <Button variant="secondary" disabled={action.disabled} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </section>
  )
}
