/** Thin sold-quota track for the admin list; red while the campaign is running. */
export function SoldTrack({ sold, total, live }: { sold: number; total: number; live: boolean }) {
  const percent = total > 0 ? Math.round((sold / total) * 100) : 0
  return (
    <span className={`afs-track${live ? ' is-live' : ''}`} role="img" aria-label={`Đã bán ${sold} trên ${total} suất`}>
      <i style={{ width: `${percent}%` }} />
    </span>
  )
}
