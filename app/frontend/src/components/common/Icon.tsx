import type { ReactNode } from 'react'

/** Line icons from the v2 design set (docs/ui-design/v2/src/lib.mjs). Always decorative: label the control instead. */
const paths = {
  search: { box: 20, stroke: 1.8, body: <><circle cx="9" cy="9" r="6" /><path d="M13.5 13.5 17 17" /></> },
  cart: { box: 20, stroke: 1.7, body: <><path d="M2 3h2.2l2 10h9.3l1.8-7H5" /><circle cx="8" cy="16.5" r="1.3" /><circle cx="14.5" cy="16.5" r="1.3" /></> },
  user: { box: 20, stroke: 1.7, body: <><circle cx="10" cy="7" r="3.5" /><path d="M3.5 17.5c0-3.6 2.9-5.6 6.5-5.6s6.5 2 6.5 5.6" /></> },
  orders: { box: 20, stroke: 1.7, body: <><rect x="4" y="2.5" width="12" height="15" rx="2" /><path d="M7 7h6M7 10.5h6M7 14h3.5" /></> },
  bell: { box: 20, stroke: 1.7, body: <><path d="M5 8a5 5 0 0 1 10 0c0 5 2 5.5 2 7H3c0-1.5 2-2 2-7Z" /><path d="M8 18h4" /></> },
  clock: { box: 16, stroke: 1.5, body: <><circle cx="8" cy="8" r="6.2" /><path d="M8 4.6V8l2.3 1.5" /></> },
  info: { box: 16, stroke: 1.5, body: <><circle cx="8" cy="8" r="6.2" /><path d="M8 7.3v3.8M8 4.9v.1" /></> },
  calendar: { box: 16, stroke: 1.5, body: <><rect x="2.5" y="3.5" width="11" height="10" rx="1.5" /><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" /></> },
  chevron: { box: 16, stroke: 1.7, body: <path d="m6 3.5 4.5 4.5L6 12.5" /> },
  trash: { box: 16, stroke: 1.5, body: <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 9h6.6l.7-9" /> },
  shield: { box: 16, stroke: 1.5, body: <><path d="M8 1.5 2.8 3.5v4c0 3.3 2.2 5.9 5.2 7 3-1.1 5.2-3.7 5.2-7v-4z" /><path d="m5.6 8 1.7 1.7 3.2-3.4" /></> },
  lock: { box: 16, stroke: 1.5, body: <><rect x="3" y="7" width="10" height="7.5" rx="1.5" /><path d="M5.3 7V5a2.7 2.7 0 0 1 5.4 0v2" /></> },
  box: { box: 20, stroke: 1.6, body: <><path d="M10 2 3 5.5v9L10 18l7-3.5v-9z" /><path d="M3 5.5 10 9l7-3.5M10 9v9" /></> },
  stack: { box: 20, stroke: 1.6, body: <><path d="m10 2.5 7.5 4-7.5 4-7.5-4z" /><path d="m2.5 10 7.5 4 7.5-4M2.5 13.5l7.5 4 7.5-4" /></> },
  zap: { box: 20, stroke: 1.6, body: <path d="M11.5 1.5 4 11h5.5l-1 7.5L16 9h-5.5z" /> },
  list: { box: 20, stroke: 1.6, body: <path d="M7 5h10M7 10h10M7 15h10M3 5h.01M3 10h.01M3 15h.01" /> },
  card: { box: 20, stroke: 1.6, body: <><rect x="2" y="4.5" width="16" height="11" rx="2" /><path d="M2 8.5h16" /></> },
  tag: { box: 20, stroke: 1.6, body: <><path d="M2.5 10.3V3h7.3l7.7 7.7-7.3 7.3z" /><circle cx="6.5" cy="7" r="1.2" /></> },
  ext: { box: 16, stroke: 1.5, body: <path d="M9 2.5h4.5V7M13.5 2.5 7 9M11 9.5v3.5H3V5h3.5" /> },
  logout: { box: 16, stroke: 1.5, body: <path d="M6 2.5H3.5v11H6M10.5 5 13.5 8l-3 3M13.5 8H6.5" /> },
  plus: { box: 16, stroke: 1.8, body: <path d="M8 3v10M3 8h10" /> },
  close: { box: 16, stroke: 1.6, body: <path d="m4 4 8 8M12 4l-8 8" /> },
  alert: { box: 16, stroke: 1.5, body: <path d="M8 2.25 14.5 13.5h-13Z M8 6.5v3 M8 11.6v.2" /> },
  image: { box: 20, stroke: 1.5, body: <><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><circle cx="7" cy="8" r="1.5" /><path d="m3 15 4.5-4.5 3 3 2.5-2.5 4 4" /></> },
} satisfies Record<string, { box: number; stroke: number; body: ReactNode }>

export type IconName = keyof typeof paths | 'bolt'

export function Icon({ name, className }: { name: IconName; className?: string }) {
  if (name === 'bolt') {
    return (
      <svg className={className ?? 'icon-sm'} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M9.2 1 3 9.2h4.3L6.4 15 13 6.6H8.6z" />
      </svg>
    )
  }
  const icon = paths[name]
  return (
    <svg
      className={className ?? (icon.box === 20 ? 'icon' : 'icon-sm')}
      viewBox={`0 0 ${icon.box} ${icon.box}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={icon.stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icon.body}
    </svg>
  )
}
