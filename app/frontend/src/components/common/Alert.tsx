import type { AriaRole, ReactNode } from 'react'

import { Icon } from './Icon'

export type AlertTone = 'info' | 'success' | 'warning' | 'danger'

export type AlertProps = {
  tone: AlertTone
  children: ReactNode
  role?: AriaRole
  className?: string
}

export function Alert({ tone, children, role, className = '' }: AlertProps) {
  return (
    <div role={role ?? (tone === 'danger' ? 'alert' : 'status')} className={`notice notice-${tone} ${className}`}>
      <Icon name={tone === 'success' ? 'shield' : 'info'} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
