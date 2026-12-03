import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { activeSkus } from '@/features/catalog/catalog.hook'
import { cardPrice } from '@/features/catalog/catalog.view'
import type { CatalogProduct } from '@/features/catalog/catalog.type'
import { formatVND } from '@/lib/format'

type Props = {
  product: CatalogProduct
  categoryName?: string
}

/** Dense v2 product card. The whole card opens the product page, where the customer picks a SKU and price source. */
export function ProductCard({ product, categoryName }: Props) {
  const { formatClock, relativeDay } = useStoreFormat()
  const price = cardPrice(product)
  const variants = activeSkus(product).length
  return (
    <li>
      <Link className="card" to={`/products/${product.id}`}>
        <div className="thumb">
          <ProductImage src={product.image_url} />
          {price && price.discount > 0 && <span className="badge badge-sale">-{price.discount}%</span>}
        </div>
        <div className="card-body">
          <div className="card-tags">
            {price?.onSale && <span className="badge badge-sale-soft"><Icon name="bolt" className="size-3" />Flash sale</span>}
          </div>
          {categoryName && <span className="card-meta">{categoryName}</span>}
          <h3 className="card-name">{product.name}</h3>
          {price ? (
            <>
              <div className="price-row">
                <span className={price.onSale ? 'price' : 'price price-plain'}>
                  {price.onSale && <span className="sr-only">Giá flash sale </span>}
                  {formatVND(price.price)}
                </span>
                {price.discount > 0 && <span className="discount">-{price.discount}%</span>}
              </div>
              {price.onSale && price.regularPrice !== price.price
                ? <span className="price-old"><span className="sr-only">Giá thường </span>{formatVND(price.regularPrice)}</span>
                : <span className="price-old invisible" aria-hidden="true">.</span>}
            </>
          ) : (
            <p className="m-0 text-xs text-[var(--muted)]">Hiện chưa có phân loại nào đang bán.</p>
          )}
          <div className={`card-foot${price?.onSale ? ' live' : ''}`}>
            {price?.onSale && price.endsAt
              ? <><Icon name="clock" />Kết thúc {formatClock(price.endsAt)} {relativeDay(price.endsAt)}</>
              : variants > 1 ? `${variants} phân loại` : 'Giá thường'}
          </div>
        </div>
      </Link>
    </li>
  )
}
