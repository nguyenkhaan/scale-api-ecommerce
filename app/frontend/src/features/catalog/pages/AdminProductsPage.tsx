import { useStoreFormat } from '@/context/store-timezone'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { FeedbackState, LoadMoreButton } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { useAdminInventoriesQuery, useAdminProductsQuery, useCategoriesQuery, useSetProductActive } from '@/features/catalog/catalog.hook'
import { usePublicFlashSalesQuery } from '@/features/flashsale/flashsale.hook'


import { adminProductKpis, inTab, liveSalePrices, lowStockThreshold, priceRange, productStock, type AdminProductTab } from '../admin-products.view'
import { isCatalogApiError } from '../catalog.service'
import type { CatalogProduct } from '../catalog.type'
import { AdminProductRow } from '../components/AdminProductRow'

const tabs: { id: AdminProductTab; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'active', label: 'Đang bán' },
  { id: 'inactive', label: 'Ngừng bán' },
  { id: 'out', label: 'Hết hàng' },
]

/** Admin product list (v2 AdminProducts): KPIs, state tabs, search and category filters, stock-aware table. */
export function AdminProductsPage() {
  const [searchParams] = useSearchParams()
  return <AdminProductsList key={searchParams.get('q') ?? ''} initialQuery={searchParams.get('q') ?? ''} />
}

/** Keyed by the header search, so a new search from the top bar resets the local filters. */
function AdminProductsList({ initialQuery }: { initialQuery: string }) {
  const { formatClock } = useStoreFormat()
  const [tab, setTab] = useState<AdminProductTab>('all')
  const [query, setQuery] = useState(initialQuery)
  const [categoryId, setCategoryId] = useState('')
  const productsQuery = useAdminProductsQuery(undefined)
  const inventoriesQuery = useAdminInventoriesQuery()
  const inventories = inventoriesQuery.data?.items ?? []
  const categories = useCategoriesQuery().data?.items ?? []
  const live = usePublicFlashSalesQuery('active').data?.items ?? []
  const setActive = useSetProductActive()

  const products = productsQuery.data?.pages.flatMap((page) => page.items) ?? []
  const inventoryBySku = new Map(inventories.map((row) => [row.sku_id, row]))
  const salePrices = liveSalePrices(live)
  const stockOf = (product: CatalogProduct) => productStock(product, inventoryBySku)
  const kpis = adminProductKpis(products, stockOf, new Set(salePrices.keys()))
  const names = new Map(categories.map((category) => [category.id, category.name]))
  const needle = query.trim().toLocaleLowerCase('vi')
  const matches = (product: CatalogProduct) =>
    (!categoryId || product.category_id === categoryId) &&
    (!needle || product.name.toLocaleLowerCase('vi').includes(needle) || product.skus.some((sku) => sku.code.toLocaleLowerCase('vi').includes(needle)))
  const shown = products.filter((product) => matches(product) && inTab(product, stockOf(product), tab))
  const count = (id: AdminProductTab) => products.filter((product) => inTab(product, stockOf(product), id)).length
  const liveCampaign = live.find((campaign) => campaign.status === 'active')

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>Sản phẩm</h1>
          <p>Sản phẩm ngừng bán vẫn được giữ để tra cứu đơn cũ, không xóa hẳn.</p>
        </div>
        <Link to="/admin/products/new" className="btn btn-primary"><span aria-hidden="true">+</span>Thêm sản phẩm</Link>
      </div>

      <section className="kpis" aria-label="Chỉ số sản phẩm">
        <div className="kpi"><span>Đang bán</span><b>{kpis.active}</b><small>trên {kpis.total} sản phẩm · {kpis.skus} SKU</small></div>
        <div className="kpi"><span>Đang giữ cho đơn chờ thanh toán</span><b>{kpis.held}</b><small>sản phẩm đang được giữ</small></div>
        <div className="kpi"><span>Sắp hết hàng</span><b>{kpis.low}</b><small className="warn">sản phẩm còn dưới {lowStockThreshold} khả dụng</small></div>
        <div className="kpi"><span>Trong flash sale đang diễn ra</span><b>{kpis.inSale}</b><small>{liveCampaign ? `${liveCampaign.name} · kết thúc ${formatClock(liveCampaign.ends_at)}` : 'Không có chương trình đang chạy'}</small></div>
      </section>

      <section className="panel admin-panel" aria-label="Danh sách sản phẩm">
        <div className="tabs" role="group" aria-label="Lọc theo trạng thái">
          {tabs.map((candidate) => (
            <button key={candidate.id} type="button" className="tab" aria-pressed={tab === candidate.id} onClick={() => setTab(candidate.id)}>
              {candidate.label}<span className="count">{count(candidate.id)}</span>
            </button>
          ))}
        </div>
        <div className="filters">
          <label className="sr-only" htmlFor="admin-product-search">Tìm sản phẩm</label>
          <input id="admin-product-search" className="input" type="search" placeholder="Tên sản phẩm hoặc mã SKU" value={query} onChange={(event) => setQuery(event.target.value)} />
          <label className="sr-only" htmlFor="admin-product-category">Danh mục</label>
          <select id="admin-product-category" className="select" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">Tất cả danh mục</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <span className="result" role="status">Hiển thị {shown.length} / {products.length}{productsQuery.hasNextPage ? '+' : ''}</span>
        </div>

        {inventoriesQuery.isError && (
          <p className="notice notice-warning m-4" role="alert">
            <Icon name="info" />
            Không tải được số liệu tồn kho. Các sản phẩm chưa có tồn sẽ không bị tính là hết hàng.{' '}
            <button type="button" className="btn btn-sm ml-2" onClick={() => void inventoriesQuery.refetch()}>Thử lại</button>
          </p>
        )}

        {productsQuery.isPending && <FeedbackState kind="loading" title="Đang tải sản phẩm" message="Vui lòng chờ trong giây lát." />}
        {productsQuery.isError && <FeedbackState kind={isCatalogApiError(productsQuery.error) && productsQuery.error.status === 403 ? 'forbidden' : 'error'} title="Không thể tải sản phẩm" message="Kiểm tra quyền quản trị hoặc thử tải lại." action={{ label: 'Thử lại', onClick: () => void productsQuery.refetch() }} />}
        {!productsQuery.isPending && !productsQuery.isError && shown.length === 0 && <FeedbackState kind="empty" title="Không có sản phẩm phù hợp." message="Đổi bộ lọc hoặc thêm sản phẩm mới." />}

        {shown.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Sản phẩm</th><th>Danh mục</th><th className="r">SKU</th><th className="r">Giá</th><th>Tồn kho</th><th>Trạng thái</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>
                {shown.map((product) => (
                  <AdminProductRow
                    key={product.id}
                    product={product}
                    categoryName={product.category_id ? names.get(product.category_id) : undefined}
                    stock={stockOf(product)}
                    stockLoading={inventoriesQuery.isPending}
                    range={priceRange(product, salePrices)}
                    inSale={product.skus.some((sku) => salePrices.has(sku.id))}
                    busy={setActive.isPending && setActive.variables?.productId === product.id}
                    onToggleActive={() => setActive.mutate({ productId: product.id, active: !product.active })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {productsQuery.hasNextPage && (
          <div className="admin-more"><LoadMoreButton loading={productsQuery.isFetchingNextPage} onClick={() => void productsQuery.fetchNextPage()} /></div>
        )}
        {setActive.isError && <p className="notice notice-danger m-4" role="alert"><Icon name="info" />Không đổi được trạng thái sản phẩm. Vui lòng thử lại.</p>}
      </section>
    </>
  )
}
