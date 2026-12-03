import { useStoreFormat } from '@/context/store-timezone'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { QuantityStepper } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import type { AddToCartInput } from '@/features/cart/cart.logic'
import type { CatalogProduct, CatalogSku } from '@/features/catalog/catalog.type'
import { skuLabel } from '@/features/catalog/catalog.view'
import { formatVND } from '@/lib/format'

const maxQuantity = 99

type Props = {
  product: CatalogProduct
  sku: CatalogSku
  busy: boolean
  onAdd: (input: AddToCartInput, productName: string) => void
}

/** Buy box: price source, quantity and add-to-cart. Adding never holds stock; the server re-quotes at preview. */
export function ProductBuyBox({ product, sku, busy, onAdd }: Props) {
  const { formatClock } = useStoreFormat()
  const offer = sku.current_offer ?? null
  const [chosen, setChosen] = useState<'flash_sale' | 'regular'>(offer ? 'flash_sale' : 'regular')
  const [quantity, setQuantity] = useState(1)
  const source = offer ? chosen : 'regular'
  const regularLimit = sku.max_quantity_per_order ? Math.min(maxQuantity, sku.max_quantity_per_order) : maxQuantity
  const limit = source === 'flash_sale' && offer ? Math.min(maxQuantity, offer.purchase_limit) : regularLimit
  const amount = Math.min(quantity, limit)
  const unitPrice = source === 'flash_sale' && offer ? offer.price : sku.regular_price

  const add = () => onAdd(
    source === 'flash_sale' && offer
      ? { skuId: sku.id, amount, priceSource: 'flash_sale', flashSaleItemId: offer.flash_sale_item_id }
      : { skuId: sku.id, amount, priceSource: 'regular' },
    product.name,
  )

  return (
    <aside className="panel buybox" aria-label="Mua hàng">
      <div className="buy-variant">
        <div className="thumb"><ProductImage src={product.image_url} /></div>
        <div><b>{skuLabel(sku)}</b><small>Mã SKU <span className="num">{sku.code}</span></small></div>
      </div>
      {offer && (
        <fieldset className="source">
          <legend className="opt-label">Mua theo</legend>
          <label>
            <input type="radio" name="price-source" checked={source === 'flash_sale'} onChange={() => setChosen('flash_sale')} />
            <span>Giá flash sale<small>Đến {formatClock(offer.ends_at)} · tối đa {offer.purchase_limit}/tài khoản</small></span>
            <span className="amt sale">{formatVND(offer.price)}</span>
          </label>
          <label>
            <input type="radio" name="price-source" checked={source === 'regular'} onChange={() => setChosen('regular')} />
            <span>Giá thường<small>Không dùng suất flash sale</small></span>
            <span className="amt">{formatVND(sku.regular_price)}</span>
          </label>
        </fieldset>
      )}
      <div className="buy-qty">
        <span className="opt-label">Số lượng</span>
        <QuantityStepper value={amount} min={1} max={limit} busy={busy} label={`Số lượng ${product.name}`} onChange={setQuantity} />
      </div>
      <div className="buy-total"><span>Tạm tính</span><span className="price">{formatVND(unitPrice * amount)}</span></div>
      <div className="buy-actions">
        <button type="button" className={`btn btn-lg btn-block ${source === 'flash_sale' ? 'btn-sale' : 'btn-primary'}`} disabled={busy} onClick={add}>
          {busy && <span className="spinner" aria-hidden="true" />}Thêm vào giỏ
        </button>
        <Link className="btn btn-outline-brand btn-block" to="/cart">Xem giỏ hàng</Link>
      </div>
      <div className="trust">
        <div><Icon name="lock" /><span>Thêm vào giỏ <b>chưa giữ hàng</b>. Suất sale chỉ được giữ khi đặt đơn thành công.</span></div>
        <div><Icon name="clock" /><span>Sau khi đặt, bạn có 5 phút để thanh toán.</span></div>
        <div><Icon name="shield" /><span>Giá cuối cùng do hệ thống xác nhận ở bước xem trước đơn.</span></div>
      </div>
    </aside>
  )
}
