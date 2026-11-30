import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'sale'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  loading?: boolean
  children?: ReactNode
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: '',
  danger: 'btn-danger',
  ghost: 'btn-ghost',
  sale: 'btn-sale',
}

export function Button({
  variant = 'primary',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-variant={variant}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`btn ${variantClasses[variant]} ${className}`}
    >
      {loading ? (
        <>
          <span aria-hidden="true" className="spinner" />
          <span>Đang xử lý…</span>
        </>
      ) : (
        children
      )}
    </button>
  )
}
