import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { Alert, FeedbackState } from '@/components/common'
import { cartGroups } from '@/features/cart/cart.view'

import { Icon } from '@/components/common/Icon'
import { CartLineItem } from '@/features/cart/components/CartLineItem'
import { CheckoutPreviewPanel } from '@/features/cart/components/CheckoutPreviewPanel'
import { useCart, useCheckoutPreview, type CartState, type CheckoutPreviewState } from '@/features/cart/cart.hook'
import type { CartItem, LineError as CartLineError } from '@/features/cart/cart.type'
import { usePlaceOrder } from '@/features/checkout/checkout.hook'
import type { PlaceOrderState } from '@/features/checkout/components/PlaceOrderSection'

const maxSkus = 20

export function CartPage() {
  const cart = useCart()
  const checkout = useCheckoutPreview(cart)
  const placeOrder = usePlaceOrder({
    preview: checkout.preview,
    acknowledged: checkout.acknowledged,
    onPriceChanged: () => void checkout.run(),
    onCartChanged: () => void cart.reload(),
    onRejected: (errors) => cart.applyLineErrors(errors.map((error) => ({ ...error, code: error.code as CartLineError['code'] }))),
  })
  return <CartPageView cart={cart} checkout={checkout} placeOrder={placeOrder} />
}

export type CartPageViewProps = {
  cart: CartState
  checkout: CheckoutPreviewState
  placeOrder?: PlaceOrderState
}

export function CartPageView({ cart, checkout, placeOrder }: CartPageViewProps) {
  const { formatClock } = useStoreFormat()
  const { items, selectedItems } = cart
  const isSelected = (item: CartItem) => selectedItems.some((selected) => selected.id === item.id)
  // Selecting a group selects every line of it; clearing it clears them all.
  const toggleGroup = (lines: CartItem[]) => {
    const allSelected = lines.every(isSelected)
    for (const line of lines) if (isSelected(line) === allSelected) cart.toggle(line.id)
  }

  return (
    <>
      <div className="cart-title">
        <h1>Giỏ hàng</h1>
        <span className="muted">{items.length}/{maxSkus} sản phẩm</span>
        {items.length === 0 && <Link className="link-more" to="/flash-sales">Tiếp tục săn Flash Sale<Icon name="chevron" /></Link>}
      </div>

      <div className="notice notice-info mb-3">
        <Icon name="lock" />
        <span>Sản phẩm trong giỏ <b>chưa được giữ</b>. Hàng và suất flash sale chỉ được giữ khi bạn đặt đơn thành công; giá có thể thay đổi trước bước đó.</span>
      </div>

      {cart.loading && <FeedbackState kind="loading" title="Đang tải giỏ hàng của bạn" message="Vui lòng chờ trong giây lát." />}

      {cart.loadError && (
        <FeedbackState kind="error" title="Không thể tải giỏ hàng" message={cart.loadError} action={{ label: 'Tải lại giỏ hàng', onClick: () => void cart.reload() }} />
      )}

      {cart.notice && <Alert tone={cart.notice.kind === 'error' ? 'danger' : 'success'} className="mb-3">{cart.notice.text}</Alert>}

      {!cart.loading && !cart.loadError && items.length === 0 && (
        <FeedbackState kind="empty" title="Giỏ hàng đang trống." message="Hãy thêm sản phẩm từ Flash Sale hoặc danh sách sản phẩm.">
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Link to="/flash-sales" className="btn btn-primary">Khám phá Flash Sale</Link>
            <Link to="/products" className="btn">Xem sản phẩm</Link>
          </div>
        </FeedbackState>
      )}

      {items.length > 0 && (
        <div className="cart-wrap">
          <div className="cart-main">
            <div className="panel cart-cols">
              <label className="col-span-2">
                <input type="checkbox" className="check" checked={selectedItems.length === items.length} onChange={cart.toggleAll} />
                <span>Tất cả ({items.length} sản phẩm)</span>
              </label>
              <span>Đơn giá</span><span>Số lượng</span><span>Thành tiền</span><span />
            </div>
            {cartGroups(items).map((group) => {
              const lines = group.items
              const sale = group.source === 'flash_sale'
              return (
                <section key={group.key} className="panel" aria-label={group.title}>
                  <div className={`cart-group-head${sale ? ' sale' : ''}`}>
                    <input type="checkbox" className="check" checked={lines.every(isSelected)} onChange={() => toggleGroup(lines)} aria-label={`Chọn nhóm ${group.title}`} />
                    {sale && <Icon name="bolt" />}
                    <span className="group-title">{group.title}</span>
                    {sale && group.endsAt && <span className="badge badge-sale-soft">Kết thúc {formatClock(group.endsAt)}</span>}
                    {sale && <span className="clock-note"><Icon name="info" />Theo giờ hệ thống</span>}
                  </div>
                  <ul className="cart-lines">
                    {lines.map((item) => (
                      <CartLineItem
                        key={item.id}
                        item={item}
                        selected={isSelected(item)}
                        busy={cart.busySku === item.sku_id}
                        problem={cart.lineProblems[item.sku_id]}
                        onToggle={() => cart.toggle(item.id)}
                        onQuantity={(quantity) => void cart.changeQuantity(item, quantity)}
                        onRemove={() => void cart.remove(item)}
                        onSwitchToRegular={() => void cart.switchToRegular(item)}
                      />
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>

          <div className="cart-aside">
            <CheckoutPreviewPanel
              selectedItems={selectedItems}
              items={items}
              preview={checkout.preview}
              changes={checkout.changes}
              acknowledged={checkout.acknowledged}
              loading={checkout.loading}
              error={checkout.error}
              onPreview={() => void checkout.run()}
              onAcknowledge={checkout.acknowledge}
              placeOrder={placeOrder}
            />
          </div>
        </div>
      )}
    </>
  )
}
