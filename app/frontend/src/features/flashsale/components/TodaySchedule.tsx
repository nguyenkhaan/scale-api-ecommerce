import { Link } from 'react-router-dom'

import { formatClock, relativeDay } from '@/lib/format'

import { scheduleOrder } from '../flashsale.view'
import type { FlashSaleCampaign } from '../flashsale.service'

const statusText = { active: 'Đang diễn ra', scheduled: 'Sắp diễn ra', ended: 'Đã kết thúc', stopped: 'Đã dừng', draft: 'Nháp' } as const

/** "20:00 – 22:00" for today's windows, "Mai 09:00" for tomorrow, "05/12 09:00" further out. */
function windowLabel(campaign: FlashSaleCampaign): string {
  const day = relativeDay(campaign.starts_at)
  if (day === 'hôm nay') return `${formatClock(campaign.starts_at)} – ${formatClock(campaign.ends_at)}`
  return `${day === 'ngày mai' ? 'Mai' : day} ${formatClock(campaign.starts_at)}`
}

/** Side panel listing the live campaign first, then upcoming ones. Times are shown from the system's schedule. */
export function TodaySchedule({ campaigns }: { campaigns: FlashSaleCampaign[] }) {
  const ordered = scheduleOrder(campaigns)
  if (ordered.length === 0) return null
  return (
    <div className="panel">
      <h2>Lịch hôm nay</h2>
      <ul className="side-list">
        {ordered.map((campaign) => (
          <li key={campaign.id}>
            <Link to={`/flash-sales/${campaign.id}`} aria-current={campaign.status === 'active' ? 'true' : undefined}>
              <span className="num">{windowLabel(campaign)}</span>
              <span className={`count${campaign.status === 'active' ? ' live' : ''}`}>{statusText[campaign.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
