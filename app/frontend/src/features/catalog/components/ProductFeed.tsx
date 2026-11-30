import { Link } from 'react-router-dom'

import { FeedbackState } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { describeProductsLoadError, useCategoriesQuery, useProductsQuery } from '@/features/catalog/catalog.hook'
import { categoryNames } from '@/features/catalog/catalog.view'
import { isCatalogApiError } from '@/features/catalog/catalog.service'
import type { CatalogCategory } from '@/features/catalog/catalog.type'

import { ProductCard } from './ProductCard'

const chipLimit = 6

/** The first few categories as chips, always keeping the selected one visible; the side bar lists the rest. */
function chipCategories(categories: CatalogCategory[], selectedId: string): CatalogCategory[] {
  const shown = categories.slice(0, chipLimit)
  const selected = categories.find((category) => category.id === selectedId)
  return selected && !shown.includes(selected) ? [...shown, selected] : shown
}

type Props = {
  title: string
  query?: string
  categoryId: string
  onCategoryChange: (categoryId: string) => void
}

/** "Gợi ý cho bạn" / search results: category chips, a dense card grid and cursor-based "Xem thêm". */
export function ProductFeed({ title, query = '', categoryId, onCategoryChange }: Props) {
  const products = useProductsQuery(query, categoryId)
  const categories = useCategoriesQuery()
  const names = categoryNames(categories.data?.items)
  const items = products.data?.pages.flatMap((page) => page.items) ?? []
  const error = products.isError ? describeProductsLoadError(products.error) : null

  return (
    <>
      <section className="panel" aria-labelledby="feed-title">
        <div className="catalog-bar">
          <div className="catalog-top">
            <h2 id="feed-title" className="squiggle">{title}</h2>
            {!products.isPending && !error && <span className="result" role="status">{items.length}{products.hasNextPage ? '+' : ''} sản phẩm</span>}
          </div>
          <button type="button" className="chip" aria-pressed={categoryId === ''} onClick={() => onCategoryChange('')}>Tất cả</button>
          <Link className="chip" to="/flash-sales"><Icon name="bolt" />Đang flash sale</Link>
          {chipCategories(categories.data?.items ?? [], categoryId).map((category) => (
            <button key={category.id} type="button" className="chip" aria-pressed={category.id === categoryId} onClick={() => onCategoryChange(category.id)}>
              {category.name}
            </button>
          ))}
        </div>
      </section>

      {products.isPending && (
        <ul className="grid-products" aria-label="Đang tải sản phẩm" aria-busy="true">
          {Array.from({ length: 10 }, (_, index) => (
            <li key={index} className="card p-0" aria-hidden="true">
              <span className="skeleton aspect-square w-full rounded-none" />
              <span className="mx-2.5 mt-2 block"><span className="skeleton h-3.5 w-11/12" /><span className="skeleton mt-2 h-3.5 w-2/3" /><span className="skeleton mt-3 h-5 w-1/2" /></span>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <FeedbackState
          kind={isCatalogApiError(products.error) && products.error.status === 429 ? 'overload' : 'error'}
          title="Không thể tải danh sách sản phẩm"
          message={error}
          action={{ label: 'Thử lại', onClick: () => void products.refetch() }}
        />
      )}

      {!products.isPending && !error && items.length === 0 && (
        <FeedbackState kind="empty" title="Chưa có sản phẩm nào." message={query ? 'Thử tìm với từ khóa khác.' : 'Danh mục hiện chưa có sản phẩm đang bán.'} />
      )}

      {items.length > 0 && (
        <ul className="grid-products" aria-label="Danh sách sản phẩm">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} categoryName={product.category_id ? names.get(product.category_id) : undefined} />
          ))}
        </ul>
      )}

      {products.hasNextPage && (
        <div className="load-more">
          <button type="button" className="btn btn-outline-brand" disabled={products.isFetchingNextPage} onClick={() => void products.fetchNextPage()}>
            {products.isFetchingNextPage && <span className="spinner" aria-hidden="true" />}
            {products.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm sản phẩm'}
          </button>
        </div>
      )}
    </>
  )
}
