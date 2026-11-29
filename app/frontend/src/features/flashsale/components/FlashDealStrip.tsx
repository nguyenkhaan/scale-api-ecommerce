import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { formatVND } from '@/lib/format'

import { discountPercent, quotaView } from '../flashsale.view'
import type { FlashSaleCampaign, FlashSaleItem } from '../flashsale.service'
import { CountdownBoxes } from './CountdownBoxes'
import { QuotaBar } from './QuotaBar'

type Props = { campaign: FlashSaleCampaign; maxItems?: number }

/** "Giá sốc hôm nay": the live campaign's deals, each linking to its product page. */
export function FlashDealStrip({ campaign, maxItems = 6 }: Props) {
  return (
    <section className="flash" aria-labelledby="flash-title">
      <div className="flash-head">
        <h2 id="flash-title" className="flash-title squiggle squiggle-sale"><Icon name="bolt" />Giá sốc hôm nay</h2>
        <div className="flash-meta">Kết thúc sau <CountdownBoxes target={campaign.ends_at} /></div>
        <span className="clock-note" title="Đếm ngược tham khảo; giờ kết thúc chính thức theo hệ thống">giờ hệ thống</span>
        <Link className="link-more" to={`/flash-sales/${campaign.id}`}>Xem tất cả<Icon name="chevron" /></Link>
      </div>
      <div className="flash-row">
        {campaign.items.slice(0, maxItems).map((item) => <FlashDeal key={item.id} item={item} />)}
      </div>
    </section>
  )
}

function FlashDeal({ item }: { item: FlashSaleItem }) {
  const percent = discountPercent(item.sale_price, item.regular_price)
  const { state } = quotaView(item)
  const closed = state === 'sold-out' || state === 'held-out'
  return (
    <Link className="flash-item" to={`/products/${item.product_id}`}>
      <span className="sr-only">{item.product_name}</span>
      <div className="thumb">
        <ProductImage src={item.image_url} />
        {percent > 0 && <span className="badge badge-sale">-{percent}%</span>}
        {closed && <div className="soldout-veil"><span>Hết suất sale</span></div>}
      </div>
      <div className="price-row"><span className="price">{formatVND(item.sale_price)}</span></div>
      <span className="price-old">{formatVND(item.regular_price)}</span>
      <QuotaBar item={item} />
      <span className="limit-note">Tối đa {item.purchase_limit}/người</span>
    </Link>
  )
}
