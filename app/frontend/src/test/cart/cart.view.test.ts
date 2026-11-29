import { describe, expect, it } from 'bun:test'

import type { CartItem } from '@/features/cart/cart.type'
import { cartGroups, referenceSummary, variantText } from '@/features/cart/cart.view'

const line = (id: string, overrides: Partial<CartItem> = {}): CartItem => ({
  id,
  sku_id: `sku-${id}`,
  quantity: 1,
  version: 1,
  price_source: 'regular',
  product_name: 'Sản phẩm',
  sku_code: id.toUpperCase(),
  reference_unit_price: 100000,
  regular_price: 100000,
  ...overrides,
})

const tee = line('tee', { price_source: 'flash_sale', quantity: 2, reference_unit_price: 129000, regular_price: 199000, campaign_name: 'Giờ vàng', sale_ends_at: '2099-01-01T15:00:00Z' })
const phones = line('phones', { price_source: 'flash_sale', reference_unit_price: 590000, regular_price: 890000, campaign_name: 'Giờ vàng' })
const bottle = line('bottle', { reference_unit_price: 250000, regular_price: 250000, sku_attributes: { 'màu': 'Bạc', 'dung tích': '500ml' } })

describe('cart view helpers', () => {
  it('groups sale lines by campaign before one regular group', () => {
    const groups = cartGroups([bottle, tee, phones])
    expect(groups.map((group) => [group.title, group.items.map((item) => item.id)])).toEqual([
      ['Giờ vàng', ['tee', 'phones']],
      ['Giá thường', ['bottle']],
    ])
    expect(groups[0].endsAt).toBe('2099-01-01T15:00:00Z')
  })

  it('sums regular prices, the flash sale saving and the reference total of the selected lines', () => {
    expect(referenceSummary([tee, phones])).toEqual({ lines: 2, subtotal: 1288000, discount: 440000, total: 848000 })
    expect(referenceSummary([])).toEqual({ lines: 0, subtotal: 0, discount: 0, total: 0 })
  })

  it('names the variant from the SKU attributes', () => {
    expect(variantText(bottle)).toBe('Bạc / 500ml')
    expect(variantText(tee)).toBe('')
  })
})
