import { useEffect, useRef, type ReactNode } from 'react'
import { IconButton } from './IconButton'
import { handleDialogKeyDown } from './dialog.logic'

export type DialogProps = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  variant?: 'modal' | 'drawer'
}

export function Dialog({ open, title, onClose, children, footer, variant = 'modal' }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    firstFocusable?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [open])

  if (!open) return null

  return (
    <div className={`fixed inset-0 z-50 flex bg-black/40 ${variant === 'drawer' ? 'items-stretch justify-end' : 'items-center justify-center p-4'}`} role="presentation">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(event) => handleDialogKeyDown(event, onClose)}
        className={`flex w-full flex-col border border-[var(--ss-color-border)] bg-[var(--ss-color-surface)] shadow-xl ${variant === 'drawer' ? 'h-dvh max-w-3xl' : 'max-h-[calc(100vh-2rem)] max-w-xl rounded-[var(--ss-radius-card)]'}`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--ss-color-border)] px-4 py-3">
          <h2 className="text-lg font-semibold text-[var(--ss-color-text)]">{title}</h2>
          <IconButton label="Đóng" onClick={onClose}>
            <span aria-hidden="true" className="text-xl leading-none">
              ×
            </span>
          </IconButton>
        </div>
        <div className="min-h-0 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[var(--ss-color-border)] px-4 py-3">{footer}</div>}
      </div>
    </div>
  )
}
