import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'

import { FeedbackState } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { CartActionNotice } from '@/features/cart/components/CartActionNotice'
import { useAddToCart } from '@/features/cart/cart.hook'
import type { AddToCartInput } from '@/features/cart/cart.logic'
import { activeSkus, describeProductsLoadError, useCategoriesQuery, useProductQuery } from '@/features/catalog/catalog.hook'
import type { CatalogProduct } from '@/features/catalog/catalog.type'

import { usePublicFlashSalesQuery } from '@/features/flashsale/flashsale.hook'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.service'

import { isCatalogApiError } from '../catalog.service'
import { ProductBuyBox } from '../components/ProductBuyBox'
import { ProductPriceBlock } from '../components/ProductPriceBlock'
import { ProductSpecs } from '../components/ProductSpecs'
import { SimilarProducts } from '../components/SimilarProducts'
import { VariantPicker } from '../components/VariantPicker'

export function ProductDetailPage() {
  const { productId = '' } = useParams()
  const productQuery = useProductQuery(productId)
  const categoriesQuery = useCategoriesQuery()
  const liveSales = usePublicFlashSalesQuery('active')
  const cartAction = useAddToCart()

  if (productQuery.isPending) {
    return <FeedbackState kind="loading" title="Đang tải sản phẩm" message="Vui lòng chờ trong giây lát." />
  }
  if (productQuery.isError || !productQuery.data) {
    const notFound = isCatalogApiError(productQuery.error) && productQuery.error.status === 404
    return <FeedbackState kind={notFound ? 'notFound' : 'error'} title={notFound ? 'Không tìm thấy sản phẩm' : 'Không thể tải sản phẩm'} message={notFound ? 'Sản phẩm này không còn được bán hoặc không tồn tại.' : describeProductsLoadError(productQuery.error)} action={{ label: 'Thử lại', onClick: () => void productQuery.refetch() }} />
  }

  const product = productQuery.data
  const category = categoriesQuery.data?.items.find((item) => item.id === product.category_id)
  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/">Trang chủ</Link><Icon name="chevron" />
        {category && <><Link to={`/products?category_id=${category.id}`}>{category.name}</Link><Icon name="chevron" /></>}
        <span aria-current="page">{product.name}</span>
      </nav>
      <ProductDetailView
        product={product}
        categoryName={category?.name ?? null}
        busy={cartAction.busyKey !== null}
        onAdd={(input, name) => void cartAction.add(input, name)}
        notice={<CartActionNotice notice={cartAction.notice} loginNext={`/products/${productId}`} />}
        liveSales={liveSales.data?.items}
      />
      {product.category_id && <SimilarProducts productId={product.id} categoryId={product.category_id} categoryName={category?.name} />}
    </>
  )
}

export type ProductDetailViewProps = {
  product: CatalogProduct
  categoryName: string | null
  busy: boolean
  onAdd: (input: AddToCartInput, productName: string) => void
  notice?: ReactNode
  /** Running sales, to show the campaign name and quota of the selected SKU's offer. */
  liveSales?: FlashSaleCampaign[]
}

export function ProductDetailView({ product, categoryName, busy, onAdd, notice, liveSales = [] }: ProductDetailViewProps) {
  const saleOf = (itemId: string) => {
    for (const campaign of liveSales) {
      const item = campaign.items.find((candidate) => candidate.id === itemId)
      if (item) return { campaignName: campaign.name, item }
    }
    return undefined
  }
  const skus = activeSkus(product)
  const [skuID, setSkuID] = useState(skus[0]?.id ?? '')
  const selected = skus.find((sku) => sku.id === skuID) ?? skus[0]
  const [sourceBySku, setSourceBySku] = useState<Record<string, 'flash_sale' | 'regular'>>({})
  const selectedPriceSource: 'flash_sale' | 'regular' = selected?.current_offer
    ? (sourceBySku[selected.id] ?? 'flash_sale')
    : 'regular'
  const handlePriceSourceChange = (next: 'flash_sale' | 'regular') => {
    if (!selected) return
    setSourceBySku((current) => ({ ...current, [selected.id]: next }))
  }

  return (
    <div className="pd">
      <section className="panel pd-gallery" aria-label="Hình sản phẩm">
        <div className="thumb"><ProductImage src={product.image_url} alt={product.name} /></div>
        <div className="pd-gallery-foot"><Icon name="info" />Ảnh minh họa, sản phẩm thực tế có thể khác đôi chút.</div>
      </section>

      <div className="pd-info">
        <section className="panel panel-pad">
          <div className="pd-brand">Danh mục: {categoryName ?? 'Sản phẩm'}{selected && <> · Mã SKU: <span className="num">{selected.code}</span></>}</div>
          <h1 className="pd-title">{product.name}</h1>
          <div className="pd-stats"><span>{skus.length > 0 ? `${skus.length} phân loại đang bán` : 'Tạm ngừng bán'}</span></div>
        </section>

        {selected && (
          <ProductPriceBlock
            sku={selected}
            priceSource={selectedPriceSource}
            sale={selected.current_offer ? saleOf(selected.current_offer.flash_sale_item_id) : undefined}
          />
        )}

        {selected ? (
          <section className="panel panel-pad" aria-label="Chọn phân loại">
            <VariantPicker skus={skus} selected={selected} onSelect={setSkuID} />
          </section>
        ) : (
          <p className="notice notice-warning m-0">Hiện chưa có phiên bản đang bán.</p>
        )}

        {selected && <ProductSpecs categoryName={categoryName} skus={skus} selected={selected} />}

        <section className="panel panel-pad pd-desc">
          <h2 className="pd-section-title">Mô tả sản phẩm</h2>
          <p>{product.description || 'Thông tin sản phẩm đang được cập nhật.'}</p>
        </section>
      </div>

      {selected && (
        <div className="buybox-col grid gap-3">
          <ProductBuyBox
            key={selected.id}
            product={product}
            sku={selected}
            busy={busy}
            priceSource={selectedPriceSource}
            onPriceSourceChange={handlePriceSourceChange}
            onAdd={onAdd}
          />
          {notice}
        </div>
      )}
    </div>
  )
}
