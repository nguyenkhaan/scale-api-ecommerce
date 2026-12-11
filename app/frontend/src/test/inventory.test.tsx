import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { CatalogApiError } from '@/features/catalog/catalog.service'
import type { Inventory } from '@/features/catalog/catalog.type'
import { AdjustmentForm } from '@/features/inventory/InventoryPage'
import { validateAdjustment } from '@/features/inventory/inventory.logic'

const inventory: Inventory = { sku_id: 'sku-1', sku_code: 'AT-DEN-M', on_hand: 120, reserved: 6, available: 114, version: 1 }

describe('inventory adjustment validation', () => {
  it('allows adding stock and reducing exactly to the reserved boundary', () => {
    expect(validateAdjustment(inventory, '5', 'Nhập hàng')).toEqual({})
    expect(validateAdjustment(inventory, '-114', 'Kiểm kê')).toEqual({})
    expect(validateAdjustment({ ...inventory, on_hand: 0, reserved: 0, available: 0 }, '1', 'Nhập hàng')).toEqual({})
  })

  it('rejects zero, fractions, unsafe integers and stock below the hold', () => {
    for (const delta of ['', '0', '1.5', 'NaN', 'Infinity', '9007199254740992', '-115']) {
      expect(validateAdjustment(inventory, delta, 'Kiểm kê').delta).toBeDefined()
    }
    expect(validateAdjustment({ ...inventory, on_hand: Number.MAX_SAFE_INTEGER }, '1', 'Nhập hàng').delta).toBeDefined()
    expect(validateAdjustment(inventory, '-115', 'Kiểm kê').delta).toContain('đang giữ (6)')
  })

  it('requires a visible reason and respects the API limit of 500 characters', () => {
    expect(validateAdjustment(inventory, '1', ' \n ').reason).toBeDefined()
    expect(validateAdjustment(inventory, '1', 'a'.repeat(501)).reason).toBeDefined()
    expect(validateAdjustment(inventory, '1', 'a'.repeat(500))).toEqual({})
  })
})

describe('uncertain inventory mutations', () => {
  it('blocks another submission after a lost response and offers the ledger', () => {
    const markup = renderToStaticMarkup(<MemoryRouter><AdjustmentForm inventory={inventory} pending={false} error={new CatalogApiError({ status: 0, code: 'NETWORK_ERROR' })} onSave={() => {}} onCancel={() => {}} onHistory={() => {}} onRefresh={() => {}} /></MemoryRouter>)
    expect(markup).toContain('Chưa xác định điều chỉnh đã được lưu hay chưa')
    expect(markup).toContain('Xem lịch sử')
    expect(markup).toMatch(/type="submit" disabled=""/)
  })
})
