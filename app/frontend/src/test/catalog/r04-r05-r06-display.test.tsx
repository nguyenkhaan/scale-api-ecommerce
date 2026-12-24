import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { adminProductKpis, inTab, productStock } from '@/features/catalog/admin-products.view'
import type { CatalogProduct, CatalogSku, Inventory } from '@/features/catalog/catalog.type'
import { AdminProductRow } from '@/features/catalog/components/AdminProductRow'
import { buyBoxQuantityLimit } from '@/features/catalog/catalog.view'
import { ProductPriceBlock } from '@/features/catalog/components/ProductPriceBlock'

const saleSku: CatalogSku = {
  id: 'sku-sale-1',
  code: 'SKU-SALE-1',
  attributes: {},
  regular_price: 250_000,
  max_quantity_per_order: 2,
  active: true,
  current_offer: {
    flash_sale_item_id: 'fsi-1',
    price: 150_000,
    purchase_limit: 5,
    starts_at: '2026-12-24T01:00:00Z',
    ends_at: '2026-12-24T10:00:00Z',
  },
}

const sampleProduct: CatalogProduct = {
  id: 'prod-1',
  name: 'Áo khoác Flash Sale',
  description: 'Mô tả',
  image_url: null,
  active: true,
  skus: [saleSku],
}

describe('R04: unknown inventory is not treated as zero / out-of-stock', () => {
  it('marks missing inventory as unknown and excludes it from out-of-stock tab and low KPI', () => {
    const emptyMap = new Map<string, Inventory>()
    const stock = productStock(sampleProduct, emptyMap)

    expect(stock.known).toBe(false)
    expect(inTab(sampleProduct, stock, 'out')).toBe(false)

    const kpis = adminProductKpis([sampleProduct], () => stock, new Set())
    expect(kpis.low).toBe(0)

    const rowHtml = renderToStaticMarkup(
      <MemoryRouter>
        <table>
          <tbody>
            <AdminProductRow
              product={sampleProduct}
              stock={stock}
              range={[150_000, 250_000]}
              inSale={true}
              busy={false}
              onToggleActive={() => undefined}
            />
          </tbody>
        </table>
      </MemoryRouter>,
    )
    expect(rowHtml).toContain('Chưa có dữ liệu tồn')
    expect(rowHtml).not.toContain('Hết hàng')
  })

  it('still classifies known zero inventory as out-of-stock', () => {
    const map = new Map<string, Inventory>([
      ['sku-sale-1', { sku_id: 'sku-sale-1', sku_code: 'SKU-SALE-1', on_hand: 0, reserved: 0, available: 0, version: 1 }],
    ])
    const stock = productStock(sampleProduct, map)
    expect(stock.known).toBe(true)
    expect(inTab(sampleProduct, stock, 'out')).toBe(true)
  })
})

describe('R05: flash sale buy box respects max_quantity_per_order', () => {
  it('clamps flash sale quantity to min(max_quantity_per_order, purchase_limit)', () => {
    // SKU max_quantity_per_order = 2, offer purchase_limit = 5 -> must cap at 2 (matches backend upsert.go).
    expect(buyBoxQuantityLimit(saleSku, 'flash_sale')).toBe(2)
    expect(buyBoxQuantityLimit(saleSku, 'regular')).toBe(2)

    const higherOrderCap: CatalogSku = { ...saleSku, max_quantity_per_order: 10 }
    expect(buyBoxQuantityLimit(higherOrderCap, 'flash_sale')).toBe(5)
    expect(buyBoxQuantityLimit(higherOrderCap, 'regular')).toBe(10)
  })
})

describe('R06: prominent price block reflects selected price source', () => {
  it('shows regular price with informative sale note when regular is selected during an active flash sale', () => {
    const regularHtml = renderToStaticMarkup(<ProductPriceBlock sku={saleSku} priceSource="regular" />)
    expect(regularHtml).toContain('250.000')
    expect(regularHtml).toContain('Giá thường')
    expect(regularHtml).toContain('Đang chọn giá thường')
    expect(regularHtml).not.toContain('pd-flash-head')

    const saleHtml = renderToStaticMarkup(<ProductPriceBlock sku={saleSku} priceSource="flash_sale" />)
    expect(saleHtml).toContain('150.000')
    expect(saleHtml).toContain('pd-flash-head')
  })
})
