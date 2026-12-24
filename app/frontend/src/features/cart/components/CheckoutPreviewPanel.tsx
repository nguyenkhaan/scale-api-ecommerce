import { Alert, Button, PriceBlock, StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { CheckoutOutcomeView } from '@/features/checkout/components/CheckoutOutcomeView'
import { PlaceOrderSection, type PlaceOrderState } from '@/features/checkout/components/PlaceOrderSection'
import type { PreviewChange } from '@/features/cart/cart.logic'
import type { CartItem, CheckoutPreview } from '@/features/cart/cart.type'
import { referenceSummary } from '@/features/cart/cart.view'
import { formatVND } from '@/lib/format'
import { useStoreFormat } from '@/context/store-timezone'

type Props = {
  selectedItems: CartItem[]
  items: CartItem[]
  preview: CheckoutPreview | null
  changes: PreviewChange[]
  acknowledged: boolean
  loading: boolean
  error: string | null
  onPreview: () => void
  onAcknowledge: () => void
  placeOrder?: PlaceOrderState
}

const sourceLabel = (source: CartItem['price_source']) => (source === 'flash_sale' ? 'Flash Sale' : 'Giá thường')

export function CheckoutPreviewPanel(props: Props) {
  const { formatClock } = useStoreFormat()
  const { selectedItems, items, preview, changes, acknowledged, loading, error } = props
  const selectedCount = selectedItems.length
  const lineName = (skuId: string) => items.find((item) => item.sku_id === skuId)?.product_name ?? 'Sản phẩm'
  const changeFor = (skuId: string) => changes.find((change) => change.sku_id === skuId)
  const canOrder = preview !== null && acknowledged
  const steps = (
    <section className="panel">
      <ol className="steps" aria-label="Các bước mua hàng">
        <li className={preview ? 'done' : undefined} aria-current={preview ? undefined : 'step'}>Giỏ hàng</li>
        <li aria-current={preview ? 'step' : undefined}>Xem trước đơn</li>
        <li>Thanh toán</li>
      </ol>
    </section>
  )

  if (!preview) {
    // Before the preview the cart only knows reference prices; the button asks the server for the real quote.
    const summary = referenceSummary(selectedItems)
    return (
      <>
        {steps}
        {props.placeOrder?.outcome && (
          <section className="panel p-4" aria-label="Trạng thái đơn đang xử lý">
            <CheckoutOutcomeView
              outcome={props.placeOrder.outcome}
              onRetry={() => void props.placeOrder?.retry()}
              onCheck={() => void props.placeOrder?.checkResult()}
              retryCountdown={props.placeOrder.retryCountdown}
            />
          </section>
        )}
        <section className="panel summary" aria-labelledby="preview-title">
          <h2 id="preview-title" className="sr-only">Tóm tắt giỏ hàng</h2>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="summary-row"><span>Tạm tính ({summary.lines} dòng)</span><span>{formatVND(summary.subtotal)}</span></div>
          {summary.discount > 0 && <div className="summary-row"><span>Giảm giá flash sale</span><span className="summary-saving">-{formatVND(summary.discount)}</span></div>}
          <div className="summary-total">
            <span>Tổng tham khảo</span>
            <span className="price">{formatVND(summary.total)}<small>Giá cuối cùng hiện ở bước xem trước đơn</small></span>
          </div>
          <Button variant="sale" loading={loading} disabled={selectedCount === 0} onClick={props.onPreview} className="btn-block btn-lg">
            Xem trước đơn ({selectedCount})
          </Button>
        </section>
        <div className="notice notice-warning"><Icon name="info" /><span>Mỗi lần đặt đơn tối đa 20 dòng. Dòng chưa chọn sẽ được giữ lại trong giỏ.</span></div>
      </>
    )
  }

  return (
    <>
      {steps}
      <section className="panel" aria-labelledby="preview-title">
        <div className="summary">
          <h2 id="preview-title">Xem trước đơn hàng</h2>
          <p className="summary-note">Tính giá ưu đãi, suất và giới hạn mua theo thời điểm hiện tại. Xem trước không giữ tồn kho.</p>

          {error && <Alert tone="danger">{error}</Alert>}

          <div className="summary-row"><span>Mặt hàng đã chọn</span><span className="font-semibold">{selectedCount}</span></div>

          {preview && (
            <>
              <h3 className="m-0 text-xs font-semibold text-[var(--muted)]">Chi tiết dòng tính giá</h3>
              <ul className="summary-lines">
                {preview.lines.map((line) => {
                  const change = changeFor(line.sku_id)
                  const sourceItem = items.find((item) => item.sku_id === line.sku_id)
                  return (
                    <li key={line.cart_item_id} className={change ? 'changed' : undefined}>
                      <div className="flex justify-between gap-2 font-medium text-[var(--ink)]">
                        <span className="min-w-0 break-words">{lineName(line.sku_id)} × {line.quantity}</span>
                        <span className="num font-semibold">{formatVND(line.subtotal)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)]">
                        <PriceBlock
                          regularPrice={sourceItem?.regular_price ?? sourceItem?.reference_unit_price ?? line.unit_price}
                          effectivePrice={line.unit_price}
                          source={line.price_source}
                          compact
                        />
                        <StatusBadge domain="priceSource" value={line.price_source} />
                      </div>
                      {change && (
                        <p className="m-0 text-[11px] font-bold text-[var(--warning)]">
                          Giá đã đổi: {formatVND(change.oldUnitPrice)} ({sourceLabel(change.oldSource)}) → {formatVND(change.newUnitPrice)} ({sourceLabel(change.newSource)})
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>

              <div className="summary-total">
                <span>Tổng cộng ({preview.currency})</span>
                <span className="price">{formatVND(preview.total_amount)}<small>Xem trước lúc {formatClock(preview.previewed_at)}</small></span>
              </div>

              {changes.length > 0 && !acknowledged && (
                <Alert tone="warning">
                  <p className="m-0 font-semibold">Giá của một số dòng đã thay đổi so với lần xem trước trước đó.</p>
                  <Button variant="secondary" onClick={props.onAcknowledge} className="mt-2">Tôi đã xem giá mới</Button>
                </Alert>
              )}
              {changes.length > 0 && acknowledged && (
                <p role="status" className="m-0 text-xs font-semibold text-[var(--ss-color-success-strong)]">Bạn đã xác nhận giá mới.</p>
              )}
            </>
          )}

          <Button loading={loading} disabled={selectedCount === 0} onClick={props.onPreview} className={`btn-block ${preview ? '' : 'btn-lg'}`} variant={preview ? 'secondary' : 'primary'}>
            Xem trước thanh toán
          </Button>
        </div>
      </section>
      {canOrder && props.placeOrder && <PlaceOrderSection state={props.placeOrder} />}
    </>
  )
}
