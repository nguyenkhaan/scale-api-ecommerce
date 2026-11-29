import { StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { formatVND } from '@/lib/format'

import { itemAttributesText } from '../bill.logic'
import type { OrderItem } from '../bill.type'

/** Order lines exactly as snapshotted at checkout: name, SKU, attributes, price source, quantity and price. */
export function OrderItemsList({ items }: { items: OrderItem[] }) {
  return (
    <section className="panel" aria-labelledby="order-items-heading">
      <div className="panel-head ord-lines-head">
        <h2 id="order-items-heading" className="panel-title">Sản phẩm</h2>
        <span className="clock-note"><Icon name="lock" />Thông tin được lưu tại thời điểm đặt đơn, không đổi theo giá hiện tại.</span>
      </div>
      <ul className="ord-lines">
        {items.map((item) => {
          const attributes = itemAttributesText(item.sku_attributes)
          return (
            <li key={item.id} className="ord-line">
              <span className="thumb"><ProductImage src={item.product_image_url} /></span>
              <div className="ord-line-info">
                <b>{item.product_name}</b>
                <small>Mã {item.sku_code}{attributes !== '' && ` · ${attributes}`}</small>
                <StatusBadge domain="priceSource" value={item.price_source} />
              </div>
              <span className="ord-line-unit num">{item.quantity} × {formatVND(item.unit_price)}</span>
              <span className="ord-line-total num">{formatVND(item.subtotal)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
