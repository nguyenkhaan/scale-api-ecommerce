import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { formatVND } from '@/lib/format'

import { discountPercent, quotaView, type CampaignKind } from '../flashsale.view'
import type { FlashSaleItem } from '../flashsale.service'
import { QuotaBar } from './QuotaBar'

type Props = {
  item: FlashSaleItem
  kind: CampaignKind
  startsAt: string
  busy: boolean
  onBuy: (item: FlashSaleItem) => void
}

/** One SKU of a campaign page. Buying adds the sale line to the cart; stock and quota are held only at checkout. */
export function FlashSaleSkuCard({ item, kind, startsAt, busy, onBuy }: Props) {
  const { formatClock } = useStoreFormat()
  const percent = discountPercent(item.sale_price, item.regular_price)
  const closed = kind === 'ended'
  const quota = quotaView(item)
  const soldOut = quota.state === 'sold-out' || quota.state === 'held-out'
  const productLink = `/products/${item.product_id}`
  return (
    <li>
      <article className={`panel cat-sku${closed ? ' cat-sku-closed' : ''}`}>
        <Link className="thumb" to={productLink} tabIndex={-1} aria-hidden="true">
          <ProductImage src={item.image_url} />
          {!closed && percent > 0 && <span className="badge badge-sale">-{percent}%</span>}
        </Link>
        <div className="cat-sku-body">
          <h3 className="card-name"><Link to={productLink}>{item.product_name}</Link></h3>
          <span className="cat-sku-meta">Mã <span className="num">{item.sku_code}</span></span>
          {closed ? (
            <>
              <span className="cat-closed-sale">Giá flash sale <s>{formatVND(item.sale_price)}</s></span>
              <span className="cat-regular">Giá thường hiện tại</span>
              <span className="price price-plain">{formatVND(item.regular_price)}</span>
            </>
          ) : (
            <>
              <div className="price-row">
                <span className="price"><span className="sr-only">Giá flash sale </span>{formatVND(item.sale_price)}</span>
                {percent > 0 && <span className="discount">-{percent}%</span>}
              </div>
              <span className="price-old"><span className="sr-only">Giá thường </span>{formatVND(item.regular_price)}</span>
            </>
          )}
          {kind === 'live' && <QuotaBar item={item} />}
          {kind === 'upcoming' && <span className="cat-quota-total">{item.quota_total} suất mở bán</span>}
          <span className="limit-note">Tối đa {item.purchase_limit} sản phẩm/tài khoản</span>
          <div className="cat-sku-actions">
            {kind === 'live' && (
              <button type="button" className="btn btn-sale btn-block" disabled={busy || soldOut} onClick={() => onBuy(item)}>
                {busy && <span className="spinner" aria-hidden="true" />}{soldOut ? 'Đã hết suất' : 'Mua ngay'}
              </button>
            )}
            {kind === 'upcoming' && (
              <>
                <button type="button" className="btn btn-block" disabled><Icon name="clock" />Mở bán lúc {formatClock(startsAt)}</button>
                <Link className="btn btn-ghost btn-block btn-sm" to={productLink}>Xem sản phẩm</Link>
              </>
            )}
            {closed && <Link className="btn btn-outline-brand btn-block" to={productLink}>Xem sản phẩm</Link>}
          </div>
        </div>
      </article>
    </li>
  )
}
