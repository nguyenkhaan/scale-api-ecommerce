import { useEffect, useRef, type ReactNode } from 'react'

/** Panel heading that takes focus when it mounts; give it a key to refocus when the panel's subject changes. */
export function FocusHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return <h2 ref={ref} tabIndex={-1} className="panel-title">{children}</h2>
}

