import { Icon } from '@/components/common/Icon'
import { CountdownBoxes } from '@/features/flashsale/components/CountdownBoxes'
import { QuotaBar } from '@/features/flashsale/components/QuotaBar'
import { discountPercent } from '@/features/flashsale/flashsale.view'
import type { FlashSaleItem } from '@/features/flashsale/flashsale.service'
import type { CatalogSku } from '@/features/catalog/catalog.type'
import { formatClock, formatDate, formatDateTime, formatVND } from '@/lib/format'

/** "20:00 – 22:00, 10/10/2026" for a one-day window, full date-times otherwise. */
function saleWindow(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt)
  if (start.toDateString() !== new Date(endsAt).toDateString()) return `${formatDateTime(startsAt)} – ${formatDateTime(endsAt)}`
  return `${formatClock(startsAt)} – ${formatClock(endsAt)}, ${formatDate(startsAt)}`
}

type Props = {
  sku: CatalogSku
  /** The running campaign's item for this offer, when the public sale list has it: name and quota for display. */
  sale?: { campaignName: string; item: FlashSaleItem }
}

/** Price of the selected SKU: the red flash sale block while an offer runs, otherwise the plain regular price. */
export function ProductPriceBlock({ sku, sale }: Props) {
  const offer = sku.current_offer
  if (!offer) {
    return (
      <section className="panel pd-price-plain" aria-label="Giá">
        <div className="pd-price"><span className="price price-plain">{formatVND(sku.regular_price)}</span><span className="badge badge-neutral">Giá thường</span></div>
      </section>
    )
  }
  const percent = discountPercent(offer.price, sku.regular_price)
  return (
    <section className="pd-flash" aria-labelledby="pd-flash-title">
      <div className="pd-flash-head">
        <span id="pd-flash-title" className="flash-title"><Icon name="bolt" />{sale?.campaignName ?? 'Flash sale'}</span>
        <span className="inline-flex items-center gap-2 text-[13px]">Kết thúc sau <CountdownBoxes target={offer.ends_at} /></span>
      </div>
      <div className="pd-flash-body">
        <div className="pd-price">
          <span className="price"><span className="sr-only">Giá flash sale </span>{formatVND(offer.price)}</span>
          {percent > 0 && <><span className="price-old text-sm"><span className="sr-only">Giá thường </span>{formatVND(sku.regular_price)}</span><span className="discount">-{percent}%</span></>}
        </div>
        <div className="pd-flash-quota">
          {sale && <QuotaBar item={sale.item} />}
          <span className="opt-label">Tối đa <b>{offer.purchase_limit}</b> sản phẩm/tài khoản{sale ? '' : ' · số suất có hạn'}</span>
        </div>
        <span className="clock-note"><Icon name="info" />{saleWindow(offer.starts_at, offer.ends_at)} · thời gian chính thức theo hệ thống</span>
      </div>
    </section>
  )
}
