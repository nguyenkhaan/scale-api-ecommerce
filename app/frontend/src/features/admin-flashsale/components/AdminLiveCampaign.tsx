import { formatCountdown } from '@/features/flashsale/flashsale.logic'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'
import { useNow } from '@/features/flashsale/use-now'
import { useStoreFormat } from '@/context/store-timezone'

import { campaignQuota, windowClock } from '../admin-flashsale.view'
import { SoldTrack } from './SoldTrack'

type Props = { campaign: FlashSaleCampaign; onTrack: () => void }

/** Summary of the running campaign: time left, sold suất and suất still held by unpaid orders. */
export function AdminLiveCampaign({ campaign, onTrack }: Props) {
  const { timeZone, relativeDay } = useStoreFormat()
  const now = useNow()
  const quota = campaignQuota(campaign)
  const day = relativeDay(campaign.starts_at, new Date(now))
  return (
    <section className="panel afs-live" aria-labelledby="afs-live-t">
      <div className="afs-live-main">
        <span className="afs-live-tag">Đang chạy</span>
        <h2 id="afs-live-t">{campaign.name}</h2>
        <p>{day.charAt(0).toLocaleUpperCase('vi') + day.slice(1)}, {windowClock(campaign, timeZone)} · {campaign.items.length} sản phẩm</p>
      </div>
      <div className="afs-live-stat">
        <span>Còn lại</span>
        <b className="num" role="timer">{formatCountdown(campaign.ends_at, now) ?? '00:00:00'}</b>
      </div>
      <div className="afs-live-stat afs-live-progress">
        <span>Đã bán</span>
        <b className="num">{quota.sold}<small>/{quota.total} suất</small></b>
        <SoldTrack sold={quota.sold} total={quota.total} live />
      </div>
      <div className="afs-live-stat">
        <span>Đang giữ</span>
        <b className="num">{quota.held}<small> suất</small></b>
        <em>chờ thanh toán</em>
      </div>
      <button type="button" className="btn btn-outline-brand" onClick={onTrack}>Theo dõi</button>
    </section>
  )
}
