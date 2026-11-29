import type { HTMLAttributes, ReactNode } from 'react'

type SurfaceElement = 'article' | 'div' | 'section'

export type SurfaceProps = HTMLAttributes<HTMLElement> & {
  as?: SurfaceElement
  children: ReactNode
}

/** White v2 panel: 8px radius, no shadow. */
export function Surface({ as = 'div', className = '', children, ...props }: SurfaceProps) {
  const Component = as
  return (
    <Component {...props} className={`panel ${className}`}>
      {children}
    </Component>
  )
}
