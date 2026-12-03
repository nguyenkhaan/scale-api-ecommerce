import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { CountdownText } from '@/features/flashsale/components/CountdownBoxes'
import { campaignSummary } from '@/features/flashsale/flashsale.view'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.service'


type Props = { live?: FlashSaleCampaign; upcoming?: FlashSaleCampaign }

/** Big banner: the live campaign with its real discount, countdown and sold quota, or the next one when none runs. */
export function PromoHero({ live, upcoming }: Props) {
  const { formatClock, formatDateTime } = useStoreFormat()
  if (!live) {
    return (
      <Link className="promo promo-calm" to={upcoming ? '/flash-sales' : '/products'}>
        <div>
          <span className="badge"><Icon name="bolt" />Flash sale mỗi ngày</span>
          <h2>{upcoming ? `${upcoming.name} sắp mở` : 'Săn deal với số suất giới hạn'}</h2>
          <p>{upcoming
            ? `Bắt đầu ${formatDateTime(upcoming.starts_at)} theo giờ hệ thống. Suất chỉ được giữ khi đặt đơn thành công.`
            : 'Giá và suất do hệ thống xác nhận khi bạn đặt đơn.'}</p>
        </div>
        <img className="art" src="/img/flash-hero.svg" alt="" />
      </Link>
    )
  }
  const summary = campaignSummary(live)
  return (
    <Link className="promo promo-sale" to={`/flash-sales/${live.id}`}>
      <div>
        <span className="badge"><Icon name="bolt" />Đang diễn ra · {formatClock(live.starts_at)} – {formatClock(live.ends_at)}</span>
        <h2>
          {live.name}
          {summary.maxDiscount > 0 && <> giảm đến <span className="hand-circle">{summary.maxDiscount}%</span></>}
        </h2>
      </div>
      <div className="promo-stats">
        <div><b className="num"><CountdownText target={live.ends_at} /></b><span>Kết thúc sau</span></div>
        <div><b className="num">{summary.sold}/{summary.total}</b><span>Suất đã bán</span></div>
        <span className="promo-note">
          <svg viewBox="0 0 34 26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M31 4C22 3 12 8 6 20" /><path d="M4 12l2 9 8-4" /></svg>
          số suất có hạn!
        </span>
      </div>
      <img className="art" src="/img/flash-hero.svg" alt="" />
    </Link>
  )
}
