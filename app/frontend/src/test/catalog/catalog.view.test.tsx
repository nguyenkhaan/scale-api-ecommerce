import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { cardPrice, categoryIcon, skuLabel } from '@/features/catalog/catalog.view'
import type { CatalogProduct, CatalogSku } from '@/features/catalog/catalog.type'
import { FlashDealStrip } from '@/features/flashsale/components/FlashDealStrip'
import { PromoHero } from '@/features/home/components/PromoHero'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.service'

const sku = (overrides: Partial<CatalogSku> = {}): CatalogSku => ({ id: 's1', code: 'AO-S', attributes: {}, regular_price: 200000, active: true, ...overrides })
const product = (skus: CatalogSku[]): CatalogProduct => ({ id: 'p1', name: 'Áo', active: true, skus })
const offer = (price: number) => ({ flash_sale_item_id: 'fi', price, starts_at: '2026-01-01T00:00:00Z', ends_at: '2099-01-01T20:00:00Z', purchase_limit: 2 })

describe('cardPrice', () => {
  it('shows the cheapest running offer with its discount', () => {
    const price = cardPrice(product([sku({ id: 'a', current_offer: offer(150000) }), sku({ id: 'b', current_offer: offer(120000) })]))
    expect(price).toMatchObject({ price: 120000, regularPrice: 200000, discount: 40, onSale: true })
  })

  it('falls back to the cheapest regular price and ignores inactive SKUs', () => {
    expect(cardPrice(product([sku({ id: 'a', regular_price: 90000, active: false }), sku({ id: 'b', regular_price: 120000 })])))
      .toMatchObject({ price: 120000, discount: 0, onSale: false })
    expect(cardPrice(product([sku({ active: false })]))).toBeNull()
  })
})

describe('catalog labels', () => {
  it('names a SKU by its attributes and maps unknown category slugs to a neutral icon', () => {
    expect(skuLabel(sku({ attributes: { color: 'Đen', size: 'M' } }))).toBe('Đen, M')
    expect(skuLabel(sku())).toBe('AO-S')
    expect(categoryIcon('dien-tu')).toBe('/img/cat-electronics.svg')
    expect(categoryIcon('khac')).toBe('/img/cat-accessory.svg')
  })
})

const live: FlashSaleCampaign = {
  id: 'c1', name: 'Flash Sale 10.10', status: 'active', starts_at: '2026-10-10T13:00:00Z', ends_at: '2099-10-10T15:00:00Z',
  items: [{ id: 'i1', sku_id: 's1', sku_code: 'AO-S', product_name: 'Áo thun', regular_price: 200000, sale_price: 110000, quota_total: 50, purchase_limit: 2, product_id: 'p1', image_url: null, quota_sold: 32, quota_remaining: 18 }],
}

describe('home flash sale blocks', () => {
  it('links each deal to its product with real price, discount and quota progress', () => {
    const markup = renderToStaticMarkup(<MemoryRouter><FlashDealStrip campaign={live} /></MemoryRouter>)
    expect(markup).toContain('Giá sốc hôm nay')
    expect(markup).toContain('href="/products/p1"')
    expect(markup).toContain('-45%')
    expect(markup).toContain('Đã bán <b>32</b>/50 suất')
    expect(markup).toContain('Tối đa 2/người')
    expect(markup).toContain('role="timer"')
  })

  it('banners the live campaign with its largest discount and sold quota', () => {
    const markup = renderToStaticMarkup(<MemoryRouter><PromoHero live={live} /></MemoryRouter>)
    expect(markup).toContain('Flash Sale 10.10')
    expect(markup).toContain('45%')
    expect(markup).toContain('32/50')
  })
})
