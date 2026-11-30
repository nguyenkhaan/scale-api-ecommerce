import { describe, expect, it } from 'bun:test'

import type { CatalogSku } from '@/features/catalog/catalog.type'
import { isValueAvailable, pickVariant, variantDimensions } from '@/features/catalog/variant.logic'

const sku = (id: string, attributes: Record<string, unknown>): CatalogSku => ({ id, code: id, attributes, regular_price: 199000, active: true })
const tees = [
  sku('den-m', { 'màu': 'Đen', 'kích cỡ': 'M' }),
  sku('trang-m', { 'màu': 'Trắng', 'kích cỡ': 'M' }),
  sku('navy-l', { 'màu': 'Xanh than', 'kích cỡ': 'L' }),
]

describe('variantDimensions', () => {
  it('splits SKUs that share text attributes into labelled rows', () => {
    expect(variantDimensions(tees)).toEqual([
      { key: 'màu', label: 'Màu', values: ['Đen', 'Trắng', 'Xanh than'] },
      { key: 'kích cỡ', label: 'Kích cỡ', values: ['M', 'L'] },
    ])
  })

  it('falls back to whole SKUs for one SKU or mismatched attributes', () => {
    expect(variantDimensions([tees[0]])).toBeNull()
    expect(variantDimensions([tees[0], sku('x', { 'màu': 'Đỏ' })])).toBeNull()
    expect(variantDimensions([sku('a', {}), sku('b', {})])).toBeNull()
  })
})

describe('picking a variant', () => {
  const rows = variantDimensions(tees)!

  it('always offers every value of the first row and only matching values below it', () => {
    expect(isValueAvailable(tees, rows, tees[0], 0, 'Xanh than')).toBe(true)
    expect(isValueAvailable(tees, rows, tees[0], 1, 'L')).toBe(false)
    expect(isValueAvailable(tees, rows, tees[2], 1, 'L')).toBe(true)
  })

  it('keeps the rows above and prefers the current rows below', () => {
    expect(pickVariant(tees, rows, tees[0], 0, 'Trắng').id).toBe('trang-m')
    expect(pickVariant(tees, rows, tees[0], 0, 'Xanh than').id).toBe('navy-l')
    expect(pickVariant(tees, rows, tees[2], 1, 'L').id).toBe('navy-l')
  })
})
