import { useState } from 'react'
import { Link } from 'react-router-dom'

import { categoryIcon } from '@/features/catalog/catalog.view'
import type { CatalogCategory } from '@/features/catalog/catalog.type'

const collapsedCount = 8

type Props = {
  categories: CatalogCategory[]
  selectedId: string
  /** When set, categories filter in place; otherwise they link to the catalog page. */
  onSelect?: (categoryId: string) => void
}

export function CategorySidebar({ categories, selectedId, onSelect }: Props) {
  const [expanded, setExpanded] = useState(false)
  const selectedIndex = categories.findIndex((category) => category.id === selectedId)
  const limit = expanded || selectedIndex >= collapsedCount ? categories.length : collapsedCount
  const entries = [{ id: '', name: 'Tất cả sản phẩm', slug: 'all' }, ...categories.slice(0, limit)]
  const hidden = categories.length - limit

  return (
    <div className="panel">
      <h2>Danh mục</h2>
      <ul className="side-list">
        <li>
          <Link to="/flash-sales"><img className="cat-ico" src="/img/cat-sale.svg" alt="" />Đang flash sale</Link>
        </li>
        {entries.map((category) => {
          const selected = category.id === selectedId
          const icon = <img className="cat-ico" src={category.id ? categoryIcon(category.slug) : '/img/cat-empty-search.svg'} alt="" />
          return (
            <li key={category.id || 'all'}>
              {onSelect ? (
                <button type="button" aria-pressed={selected} onClick={() => onSelect(category.id)}>{icon}{category.name}</button>
              ) : (
                <Link to={category.id ? `/products?category_id=${category.id}` : '/products'} aria-current={selected ? 'true' : undefined}>
                  {icon}{category.name}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
      {(hidden > 0 || expanded) && categories.length > collapsedCount && (
        <button type="button" className="link-more mx-2 mt-1 border-0 bg-transparent p-1" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Thu gọn' : `Xem thêm ${hidden} danh mục`}
        </button>
      )}
    </div>
  )
}
