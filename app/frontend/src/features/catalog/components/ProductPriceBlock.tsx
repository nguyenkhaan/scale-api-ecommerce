import { Icon } from '@/components/common/Icon'
import { CountdownBoxes } from '@/features/flashsale/components/CountdownBoxes'
import { QuotaBar } from '@/features/flashsale/components/QuotaBar'
import { discountPercent } from '@/features/flashsale/flashsale.view'
import type { FlashSaleItem } from '@/features/flashsale/flashsale.service'
import type { CatalogSku } from '@/features/catalog/catalog.type'
import { formatClock, formatDate, formatDateTime, formatVND } from '@/lib/format'
import { useStoreFormat } from '@/context/store-timezone'

/** "20:00 – 22:00, 10/10/2026" for a one-day window, full date-times otherwise. */
function saleWindow(startsAt: string, endsAt: string, timeZone?: string): string {
  if (formatDate(startsAt, timeZone) !== formatDate(endsAt, timeZone)) return `${formatDateTime(startsAt, timeZone)} – ${formatDateTime(endsAt, timeZone)}`
  return `${formatClock(startsAt, timeZone)} – ${formatClock(endsAt, timeZone)}, ${formatDate(startsAt, timeZone)}`
}

type Props = {
  sku: CatalogSku
  /** Selected price source from buy box; defaults to flash_sale when an offer is active (R06). */
  priceSource?: 'flash_sale' | 'regular'
  /** The running campaign's item for this offer, when the public sale list has it: name and quota for display. */
  sale?: { campaignName: string; item: FlashSaleItem }
}

/** Price of the selected SKU: reflects the chosen price source when a flash sale offer is running. */
export function ProductPriceBlock({ sku, priceSource, sale }: Props) {
  const { timeZone } = useStoreFormat()
  const offer = sku.current_offer
  const effectiveSource = offer ? (priceSource ?? 'flash_sale') : 'regular'
  if (!offer || effectiveSource === 'regular') {
    return (
      <section className="panel pd-price-plain" aria-label="Giá">
        <div className="pd-price">
          <span className="price price-plain">{formatVND(sku.regular_price)}</span>
          <span className="badge badge-neutral">Giá thường</span>
        </div>
        {offer && (
          <p className="clock-note mt-2 mb-0">
            <Icon name="info" />
            Đang chọn giá thường · Flash sale {formatVND(offer.price)} vẫn đang mở đến {formatClock(offer.ends_at, timeZone)}.
          </p>
        )}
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
        <span className="clock-note"><Icon name="info" />{saleWindow(offer.starts_at, offer.ends_at, timeZone)} · thời gian chính thức theo hệ thống</span>
      </div>
    </section>
  )
}
