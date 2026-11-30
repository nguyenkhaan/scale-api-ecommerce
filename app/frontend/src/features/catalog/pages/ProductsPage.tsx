import { Link, useSearchParams } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { useCategoriesQuery } from '@/features/catalog/catalog.hook'
import { CategorySidebar } from '@/features/catalog/components/CategorySidebar'
import { ProductFeed } from '@/features/catalog/components/ProductFeed'

/** Catalog listing for search results and category browsing; filters live in the URL so results can be shared. */
export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('query')?.trim() ?? ''
  const categoryID = searchParams.get('category_id') ?? ''
  const categories = useCategoriesQuery()
  const category = categories.data?.items.find((item) => item.id === categoryID)
  const title = query ? `Kết quả cho “${query}”` : category?.name ?? 'Tất cả sản phẩm'

  function selectCategory(selectedID: string) {
    const next = new URLSearchParams(searchParams)
    if (selectedID) next.set('category_id', selectedID)
    else next.delete('category_id')
    setSearchParams(next)
  }

  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/">Trang chủ</Link><Icon name="chevron" />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="home">
        <aside className="side" aria-label="Danh mục">
          <CategorySidebar categories={categories.data?.items ?? []} selectedId={categoryID} />
        </aside>
        <div className="home-main">
          <h1 className="sr-only">{title}</h1>
          {categories.isError && <p role="status" className="m-0 text-sm text-[var(--muted)]">Không tải được danh mục; bạn vẫn có thể xem tất cả sản phẩm.</p>}
          <ProductFeed title={title} query={query} categoryId={categoryID} onCategoryChange={selectCategory} />
        </div>
      </div>
    </>
  )
}
