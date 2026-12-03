import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'


import { campaignKind, campaignSummary } from '../flashsale.view'
import type { FlashSaleCampaign } from '../flashsale.service'
import { useNow } from '../use-now'
import { CountdownBoxes } from './CountdownBoxes'

const thumbs = 4
const dayMs = 86_400_000

const badges = {
  live: <span className="badge badge-sale"><Icon name="bolt" />Đang diễn ra</span>,
  upcoming: <span className="badge badge-brand"><Icon name="clock" />Sắp diễn ra</span>,
  ended: <span className="badge badge-neutral">Đã kết thúc</span>,
}

/** One campaign in the list: its window, products, sold quota or start time, and a link to its page. */
export function FlashSaleCampaignRow({ campaign }: { campaign: FlashSaleCampaign }) {
  const { formatClock, formatClockDate, formatDayMonth } = useStoreFormat()
  const kind = campaignKind(campaign.status)
  const summary = campaignSummary(campaign)
  const more = campaign.items.length - thumbs
  const now = useNow(kind === 'upcoming')
  const opensSoon = new Date(campaign.starts_at).getTime() - now < dayMs
  const titleId = `camp-${campaign.id}`
  const note = {
    live: `${summary.sold}/${summary.total} suất đã bán`,
    upcoming: `${campaign.items.length} sản phẩm · ${summary.total} suất`,
    ended: `Đã kết thúc lúc ${formatClockDate(campaign.ends_at)}`,
  }[kind]
  return (
    <article className={`panel cat-camp cat-camp-${kind}`} aria-labelledby={titleId}>
      <div className="cat-camp-when">
        <b className="num">{formatClock(campaign.starts_at)} – {formatClock(campaign.ends_at)}</b>
        <span><Icon name="calendar" />{formatDayMonth(campaign.starts_at)}</span>
      </div>
      <div className="cat-camp-main">
        <div className="cat-camp-title"><h3 id={titleId}>{campaign.name}</h3>{badges[kind]}</div>
        <div className="cat-camp-meta">
          <span>Bắt đầu: <b className="num">{formatClockDate(campaign.starts_at)}</b></span>
          <span>Kết thúc: <b className="num">{formatClockDate(campaign.ends_at)}</b></span>
        </div>
        <div className="cat-camp-items">
          {campaign.items.slice(0, thumbs).map((item) => <div key={item.id} className="thumb"><ProductImage src={item.image_url} /></div>)}
          {more > 0 && <span className="cat-camp-more">+{more}</span>}
          <span className="cat-camp-sold">{note}</span>
        </div>
      </div>
      <div className="cat-camp-side">
        {kind === 'live' && <div className="cat-camp-timer"><span className="muted">Kết thúc sau</span><CountdownBoxes target={campaign.ends_at} /></div>}
        {kind === 'upcoming' && (opensSoon
          ? <div className="cat-camp-timer"><span className="muted">Mở sau</span><CountdownBoxes target={campaign.starts_at} /></div>
          : <div className="cat-camp-timer"><span className="muted">Mở lúc {formatClockDate(campaign.starts_at)}</span></div>)}
        <Link className={`btn ${kind === 'live' ? 'btn-sale' : kind === 'upcoming' ? 'btn-outline-brand' : ''}`} to={`/flash-sales/${campaign.id}`}>
          Xem chương trình
        </Link>
      </div>
    </article>
  )
}
