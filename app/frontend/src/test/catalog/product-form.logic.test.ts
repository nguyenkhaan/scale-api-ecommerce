import { describe, expect, it } from 'bun:test'

import { CatalogApiError } from '@/features/catalog/catalog.service'
import type { CatalogProduct, CatalogSku } from '@/features/catalog/catalog.type'
import { describeSaveFailure, summaryItems } from '@/features/catalog/product-form.errors'
import { afterEditSave, createRequest, draftFromProduct, fieldId, newSkuRow, rowFromSku, skuUpdate, validateDraft, type ProductDraft } from '@/features/catalog/product-form.logic'

const product: CatalogProduct = {
  id: 'p1',
  name: 'Áo thun basic',
  description: 'Cotton',
  category_id: 'c1',
  image_url: '/img/products/tshirt-black.svg',
  active: true,
  skus: [{ id: 's1', code: 'AT-DEN-M', attributes: { màu: 'Đen', size: 'M' }, regular_price: 199000, active: true, max_quantity_per_order: 5 }],
}

const filledRow = (code: string) => ({ ...newSkuRow(), code, regularPrice: '1000', maxQuantity: '2', initialOnHand: '10' })

describe('product form draft', () => {
  it('starts a new product with one blank SKU line and loads a saved one as fixed lines', () => {
    const blank = draftFromProduct()
    expect(blank.rows).toHaveLength(1)
    expect(blank.rows[0].id).toBeUndefined()

    const saved = draftFromProduct(product)
    expect(saved).toMatchObject({ name: 'Áo thun basic', categoryId: 'c1', imageUrl: '/img/products/tshirt-black.svg' })
    expect(saved.rows[0]).toMatchObject({ id: 's1', code: 'AT-DEN-M', regularPrice: '199000', maxQuantity: '5', active: true })
    expect(saved.rows[0].attributes).toEqual([{ key: 'màu', value: 'Đen' }, { key: 'size', value: 'M' }])
  })

  it('flags required, duplicate and out-of-range values on the control they belong to', () => {
    const first = filledRow('SKU-1')
    const dup = { ...filledRow('SKU-1'), regularPrice: '0', maxQuantity: '0', initialOnHand: '-1', attributes: [{ key: '', value: 'Đen' }] }
    const draft: ProductDraft = { name: '  ', description: '', categoryId: '', imageUrl: '//cdn.example/a.png', rows: [first, dup] }
    const errors = validateDraft(draft)

    expect(errors['pf-name']).toBe('Vui lòng nhập tên sản phẩm')
    expect(errors['pf-img']).toBeDefined()
    expect(errors[fieldId(first.key, 'code')]).toBeUndefined()
    expect(errors[fieldId(dup.key, 'code')]).toBe('Mã SKU bị trùng')
    expect(errors[fieldId(dup.key, 'attrs')]).toBe('Nhập tên cho mỗi thuộc tính')
    expect(errors[fieldId(dup.key, 'price')]).toBe('Giá phải lớn hơn 0')
    expect(errors[fieldId(dup.key, 'max')]).toBe('Phải từ 1 trở lên')
    expect(errors[fieldId(dup.key, 'stock')]).toBe('Tồn ban đầu không được âm')
    expect(summaryItems(errors, draft.rows).map((item) => item.text)).toContain('Dòng 2: mã SKU bị trùng')
  })

  it('accepts root-relative images and builds a create request without empty attributes', () => {
    const row = { ...filledRow(' SKU-1 '), attributes: [{ key: ' Màu ', value: ' Đen ' }, { key: '', value: '' }] }
    const draft: ProductDraft = { name: ' Áo ', description: 'x', categoryId: '', imageUrl: '/img/a.svg', rows: [row] }
    expect(validateDraft(draft)).toEqual({})
    expect(createRequest(draft)).toEqual({
      name: 'Áo',
      description: 'x',
      image_url: '/img/a.svg',
      skus: [{ code: 'SKU-1', attributes: { Màu: 'Đen' }, regular_price: 1000, max_quantity_per_order: 2, initial_on_hand: 10 }],
    })
  })

  it('rejects values the columns cannot hold', () => {
    const row = { ...filledRow('SKU-1'), maxQuantity: '3000000000', regularPrice: '99999999999999999' }
    const errors = validateDraft({ name: 'Áo', description: '', categoryId: '', imageUrl: '', rows: [row] })
    expect(errors[fieldId(row.key, 'max')]).toBe('Số lượng quá lớn')
    expect(errors[fieldId(row.key, 'price')]).toBe('Giá quá lớn')
  })

  it('continues an edit from the write responses and keeps failed rows as typed', () => {
    const draft = draftFromProduct(product)
    const edited = { ...draft.rows[0], regularPrice: '150000' }
    const okNew = filledRow('NEW-OK')
    const badNew = filledRow('NEW-BAD')
    const typed = { ...draft, rows: [edited, okNew, badNew] }
    const savedNew: CatalogSku = { id: 's9', code: 'NEW-OK', attributes: {}, regular_price: 1000, active: true, max_quantity_per_order: 2 }
    const written = new Map<string, CatalogSku>([[edited.key, { ...product.skus[0], regular_price: 150000 }], [okNew.key, savedNew]])
    const { product: after, draft: next } = afterEditSave(product, typed, written, new Map([[badNew.key, badNew]]))

    expect(after.skus.map((sku) => [sku.id, sku.regular_price])).toEqual([['s1', 150000], ['s9', 1000]])
    expect(next.rows.map((row) => row.id ?? row.code)).toEqual(['s1', 's9', 'NEW-BAD'])
    expect(next.rows[2]).toBe(badNew)
  })

  it('sends only the SKU fields that changed', () => {
    const row = rowFromSku(product.skus[0])
    expect(skuUpdate(row, product.skus[0])).toBeNull()
    expect(skuUpdate({ ...row, regularPrice: '150000', active: false }, product.skus[0])).toEqual({ regular_price: 150000, active: false })
  })
})

describe('product form save failures', () => {
  const rows = [filledRow('A'), filledRow('B')]

  it('puts indexed server violations on the matching SKU line', () => {
    const error = new CatalogApiError({ status: 422, code: 'VALIDATION_ERROR', violations: [{ field: 'skus[1].regular_price', reason: 'must be a positive integer' }, { field: 'name', reason: 'is required' }] })
    const failure = describeSaveFailure(error, (index) => (index === null ? undefined : rows[index]))
    expect(failure.errors).toEqual({ [fieldId(rows[1].key, 'price')]: 'Giá phải lớn hơn 0', 'pf-name': 'Vui lòng nhập tên sản phẩm' })
    expect(failure.general).toBeNull()
  })

  it('maps bare update-SKU fields onto the row being written', () => {
    const error = new CatalogApiError({ status: 422, code: 'VALIDATION_ERROR', violations: [{ field: 'max_quantity_per_order', reason: 'must be a positive integer' }] })
    expect(describeSaveFailure(error, () => rows[1]).errors).toEqual({ [fieldId(rows[1].key, 'max')]: 'Phải từ 1 trở lên' })
  })

  it('marks a taken code on the single SKU being written, or summarises it when the line is unknown', () => {
    const conflict = new CatalogApiError({ status: 409, code: 'SKU_CODE_ALREADY_EXISTS' })
    expect(describeSaveFailure(conflict, () => rows[0]).errors).toEqual({ [fieldId(rows[0].key, 'code')]: 'Mã SKU đã tồn tại' })
    expect(describeSaveFailure(conflict, () => undefined).general).toContain('mã SKU đã tồn tại')
  })
})
