import { Link } from 'react-router-dom'

import { ProductImage } from '@/components/common/ProductImage'
import { formatVND } from '@/lib/format'

import { lowStockThreshold, type ProductStock } from '../admin-products.view'
import type { CatalogProduct } from '../catalog.type'

type Props = {
  product: CatalogProduct
  categoryName?: string
  stock: ProductStock
  stockLoading?: boolean
  range: [number, number] | null
  inSale: boolean
  busy: boolean
  onToggleActive: () => void
}

/** One product of the admin table (v2 AdminProducts): stock as available + held, never just on_hand. */
export function AdminProductRow({ product, categoryName, stock, stockLoading = false, range, inSale, busy, onToggleActive }: Props) {
  const availablePct = stock.onHand > 0 ? (stock.available / stock.onHand) * 100 : 0
  const heldPct = stock.onHand > 0 ? (stock.reserved / stock.onHand) * 100 : 0
  return (
    <tr>
      <td>
        <div className="prod-cell">
          <div className="thumb"><ProductImage src={product.image_url} /></div>
          <div>
            <b>{product.name}</b>
            <small>{categoryName ?? 'Chưa phân loại'}{inSale && <> · <span className="sale">Trong flash sale</span></>}</small>
          </div>
        </div>
      </td>
      <td>{categoryName ?? '—'}</td>
      <td className="r">{product.skus.length}</td>
      <td className="r">{range ? (range[0] === range[1] ? formatVND(range[0]) : `${formatVND(range[0])} – ${formatVND(range[1])}`) : '—'}</td>
      <td>
        {stock.known ? (
          <div className="stock">
            <span><b className="num">{stock.available}</b> khả dụng{stock.reserved > 0 && <> · {stock.reserved} đang giữ</>}</span>
            <div className="stock-bar" aria-hidden="true"><i className="avail" style={{ width: `${availablePct}%` }} /><i className="held" style={{ width: `${heldPct}%` }} /></div>
            {product.active && stock.available === 0 && <small>Hết hàng</small>}
            {product.active && stock.available > 0 && stock.available < lowStockThreshold && <small>Sắp hết</small>}
          </div>
        ) : (
          <div className="stock">
            <span className="muted">{stockLoading ? 'Đang tải tồn kho…' : 'Chưa có dữ liệu tồn'}</span>
          </div>
        )}
      </td>
      <td><span className={`status ${product.active ? 'on' : 'off'}`}>{product.active ? 'Đang bán' : 'Ngừng bán'}</span></td>
      <td>
        <div className="row-actions">
          <Link to={`/admin/products/${product.id}`} aria-label={`Sửa ${product.name}`}>Sửa</Link>
          <button type="button" className={product.active ? 'danger' : undefined} disabled={busy} onClick={onToggleActive}>
            {product.active ? 'Ngừng bán' : 'Mở bán lại'}
          </button>
        </div>
      </td>
    </tr>
  )
}
