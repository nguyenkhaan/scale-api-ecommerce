import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'

import { useProductsQuery } from '../catalog.hook'
import { ProductCard } from './ProductCard'

const shown = 6

/** Other products of the same category; hidden when there are none. */
export function SimilarProducts({ productId, categoryId, categoryName }: { productId: string; categoryId: string; categoryName?: string }) {
  const products = useProductsQuery('', categoryId)
  const items = (products.data?.pages[0]?.items ?? []).filter((product) => product.id !== productId).slice(0, shown)
  if (items.length === 0) return null
  return (
    <section className="panel pd-similar" aria-labelledby="similar-title">
      <div className="panel-head">
        <h2 id="similar-title" className="panel-title">Sản phẩm tương tự</h2>
        <Link className="link-more" to={`/products?category_id=${categoryId}`}>Xem thêm<Icon name="chevron" /></Link>
      </div>
      <ul className="hscroll" aria-label="Sản phẩm tương tự">
        {items.map((product) => <ProductCard key={product.id} product={product} categoryName={categoryName} />)}
      </ul>
    </section>
  )
}
