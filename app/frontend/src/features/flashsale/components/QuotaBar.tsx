import { quotaView } from '../flashsale.view'
import type { FlashSaleItem } from '../flashsale.service'

type Props = { item: Pick<FlashSaleItem, 'quota_total' | 'quota_sold' | 'quota_remaining'> }

/** The v2 signature: a 6px track plus a label. Display only; checkout re-checks the quota under lock. */
export function QuotaBar({ item }: Props) {
  const quota = quotaView(item)
  const closed = quota.state === 'sold-out' || quota.state === 'held-out'
  const width = closed ? 100 : Math.max(4, quota.claimedPercent)
  return (
    <div className={`quota${closed ? ' soldout' : ''}`}>
      <div className="quota-track" role="img" aria-label={`Đã bán ${quota.sold} trên ${quota.total} suất, còn ${quota.remaining} suất`}>
        <i style={{ width: `${width}%` }} />
      </div>
      <span className="quota-label">
        {quota.state === 'sold-out' && 'Đã hết suất'}
        {quota.state === 'held-out' && 'Tạm hết suất · có thể mở lại khi đơn giữ suất hết hạn'}
        {quota.state === 'almost-gone' && <><b className="hand">Sắp hết!</b> còn {quota.remaining} suất</>}
        {quota.state === 'open' && <>Đã bán <b>{quota.sold}</b>/{quota.total} suất</>}
      </span>
    </div>
  )
}
