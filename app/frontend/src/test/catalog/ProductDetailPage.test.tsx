import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { ProductDetailView } from '@/features/catalog/pages/ProductDetailPage'
import type { CatalogProduct } from '@/features/catalog/catalog.type'

const product: CatalogProduct = {
  id: 'product-1',
  name: 'Tai nghe SaleScale',
  description: 'Âm thanh rõ, thiết kế gọn.',
  image_url: null,
  active: true,
  category_id: 'category-1',
  skus: [{ id: 'sku-1', code: 'HEADPHONE-BLK', attributes: { color: 'black' }, regular_price: 450000, active: true }],
}

function render(value: CatalogProduct) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <ProductDetailView product={value} categoryName="Điện tử" busy={false} onAdd={() => undefined} />
    </MemoryRouter>,
  )
}

describe('ProductDetailView', () => {
  it('shows product details, category and active SKU purchase controls', () => {
    const markup = render(product)

    expect(markup).toContain('Tai nghe SaleScale')
    expect(markup).toContain('Âm thanh rõ, thiết kế gọn.')
    expect(markup).toContain('Điện tử')
    expect(markup).toContain('HEADPHONE-BLK')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).toContain('Thêm vào giỏ')
    expect(markup).toContain('chưa giữ hàng')
    expect(markup).not.toContain('Giá flash sale')
  })

  it('offers the running flash sale price as the default source, with the regular price as an alternative', () => {
    const onSale: CatalogProduct = {
      ...product,
      skus: [{
        ...product.skus[0],
        current_offer: { flash_sale_item_id: 'item-1', price: 299000, starts_at: '2026-11-28T10:00:00Z', ends_at: '2099-11-28T12:00:00Z', purchase_limit: 2 },
      }],
    }
    const markup = render(onSale)

    expect(markup).toContain('Giá flash sale')
    expect(markup).toContain('299.000')
    expect(markup).toContain('-34%')
    expect(markup).toContain('tối đa 2/tài khoản')
    expect(markup).toContain('role="timer"')
    expect(markup).toMatch(/type="radio"[^>]*checked=""/)
    expect(markup).toContain('btn-sale')
  })

  it('shows unavailable state without purchase controls when no active SKU exists', () => {
    const markup = render({ ...product, skus: [{ ...product.skus[0], active: false }] })

    expect(markup).toContain('Hiện chưa có phiên bản đang bán.')
    expect(markup).not.toContain('Thêm vào giỏ')
  })
})
