import { canSwitchToRegular } from '@/features/cart/cart.logic'
import type { LineProblem } from '@/features/cart/cart.hook'
import type { CartItem } from '@/features/cart/cart.type'
import { variantText } from '@/features/cart/cart.view'
import { Button, QuantityStepper, StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { formatVND } from '@/lib/format'

type Props = {
  item: CartItem
  selected: boolean
  busy: boolean
  problem?: LineProblem
  onToggle: () => void
  onQuantity: (quantity: number) => void
  onRemove: () => void
  onSwitchToRegular: () => void
}

export function PriceSourceBadge({ source }: { source: CartItem['price_source'] }) {
  return <StatusBadge domain="priceSource" value={source} />
}

/** One cart row. The unit price is a reference only; the preview re-quotes it on the server. */
export function CartLineItem({ item, selected, busy, problem, onToggle, onQuantity, onRemove, onSwitchToRegular }: Props) {
  const variant = variantText(item)
  const sale = item.price_source === 'flash_sale'
  const regular = item.regular_price ?? item.reference_unit_price
  const limit = sale && item.purchase_limit ? item.purchase_limit : Number.MAX_SAFE_INTEGER
  return (
    <li>
      <article className={`cart-line${busy ? ' opacity-70' : ''}`}>
        <input type="checkbox" className="check" checked={selected} onChange={onToggle} aria-label={`Chọn ${item.product_name}`} />
        <div className="line-product">
          <div className="thumb"><ProductImage src={item.image_url} /></div>
          <div className="min-w-0">
            <p className="line-name">{item.product_name}</p>
            <div className="line-meta">
              <span>{variant && <>Phân loại: {variant} · </>}Mã <span className="num">{item.sku_code}</span></span>
            </div>
            <div className="line-badge"><PriceSourceBadge source={item.price_source} /></div>
          </div>
        </div>
        <div className="line-price">
          <span className="price"><span className="sr-only">Giá tham khảo </span>{formatVND(item.reference_unit_price)}</span>
          {sale && regular > item.reference_unit_price && <span className="price-old"><span className="sr-only">Giá thường </span>{formatVND(regular)}</span>}
        </div>
        <div className="line-qty">
          <QuantityStepper value={item.quantity} min={1} max={limit} busy={busy} label={`Số lượng ${item.product_name}`} onChange={onQuantity} />
          {sale && item.purchase_limit && <span className="qty-note">Tối đa {item.purchase_limit}/tài khoản</span>}
        </div>
        <span className="line-total">{formatVND(item.reference_unit_price * item.quantity)}</span>
        <button type="button" className="line-remove" disabled={busy} onClick={onRemove} aria-label={`Xóa ${item.product_name}`}>
          <Icon name="trash" />
        </button>
        {problem && (
          <div role="alert" className="line-problem notice notice-danger">
            <Icon name="info" />
            <div>
              <p className="m-0 font-semibold">{problem.message}</p>
              {problem.code && canSwitchToRegular(item.price_source, problem.code) && (
                <Button variant="ghost" disabled={busy} onClick={onSwitchToRegular} className="mt-1 min-h-8 px-0 underline">
                  Chuyển sang giá thường
                </Button>
              )}
            </div>
          </div>
        )}
      </article>
    </li>
  )
}
