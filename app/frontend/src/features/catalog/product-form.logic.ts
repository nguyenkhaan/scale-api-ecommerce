import type { CatalogProduct, CatalogSku, CreateProductRequest, CreateSkuInput, UpdateProductRequest, UpdateSkuRequest } from './catalog.type'

export type AttrDraft = { key: string; value: string }

/** One SKU line of the form. `id` is set once the SKU is saved; code, attributes and initial stock are then fixed. */
export type SkuRow = {
  key: string
  id?: string
  code: string
  attributes: AttrDraft[]
  regularPrice: string
  maxQuantity: string
  initialOnHand: string
  active: boolean
}

export type ProductDraft = { name: string; description: string; categoryId: string; imageUrl: string; rows: SkuRow[] }

/** Messages keyed by the id of the control they belong to, so the summary can link to it. */
export type FormErrors = Record<string, string>

export type RowField = 'code' | 'attrs' | 'price' | 'max' | 'stock'

export const fieldId = (rowKey: string, field: RowField) => `pf-${rowKey}-${field}`

let sequence = 0
export function newSkuRow(): SkuRow {
  sequence += 1
  return { key: `new${sequence}`, code: '', attributes: [{ key: '', value: '' }], regularPrice: '', maxQuantity: '5', initialOnHand: '0', active: true }
}

export function rowFromSku(sku: CatalogSku): SkuRow {
  return {
    key: sku.id,
    id: sku.id,
    code: sku.code,
    attributes: Object.entries(sku.attributes).map(([key, value]) => ({ key, value: String(value) })),
    regularPrice: String(sku.regular_price),
    maxQuantity: sku.max_quantity_per_order === undefined ? '' : String(sku.max_quantity_per_order),
    initialOnHand: '',
    active: sku.active,
  }
}

export function draftFromProduct(product?: CatalogProduct): ProductDraft {
  if (!product) return { name: '', description: '', categoryId: '', imageUrl: '', rows: [newSkuRow()] }
  return {
    name: product.name,
    description: product.description ?? '',
    categoryId: product.category_id ?? '',
    imageUrl: product.image_url ?? '',
    rows: product.skus.map(rowFromSku),
  }
}

/** Postgres `integer` for the per-order cap; prices and stock are `bigint`, bounded here by what a JS number holds exactly. */
const maxPerOrderLimit = 2_147_483_647
const isWhole = (text: string, min: number, max = Number.MAX_SAFE_INTEGER) => /^\d+$/.test(text.trim()) && Number(text) >= min && Number(text) <= max
const isImageUrl = (text: string) => /^https?:\/\/\S+$/i.test(text) || (text.startsWith('/') && !text.startsWith('//'))

export const messages = {
  name: 'Vui lòng nhập tên sản phẩm',
  nameLong: 'Tên sản phẩm tối đa 200 ký tự',
  descLong: 'Mô tả tối đa 5000 ký tự',
  image: 'Đường dẫn ảnh phải bắt đầu bằng http(s):// hoặc /',
  code: 'Vui lòng nhập mã SKU',
  codeLong: 'Mã SKU tối đa 100 ký tự',
  codeDup: 'Mã SKU bị trùng',
  codeTaken: 'Mã SKU đã tồn tại',
  attrKey: 'Nhập tên cho mỗi thuộc tính',
  attrDup: 'Tên thuộc tính bị trùng',
  price: 'Giá phải lớn hơn 0',
  priceHigh: 'Giá quá lớn',
  max: 'Phải từ 1 trở lên',
  maxHigh: 'Số lượng quá lớn',
  stock: 'Tồn ban đầu không được âm',
  stockHigh: 'Tồn ban đầu quá lớn',
}

export function validateDraft(draft: ProductDraft): FormErrors {
  const errors: FormErrors = {}
  const name = draft.name.trim()
  if (!name) errors['pf-name'] = messages.name
  else if (name.length > 200) errors['pf-name'] = messages.nameLong
  if (draft.description.length > 5000) errors['pf-desc'] = messages.descLong
  if (draft.imageUrl.trim() && !isImageUrl(draft.imageUrl.trim())) errors['pf-img'] = messages.image

  const codes = draft.rows.map((row) => row.code.trim())
  draft.rows.forEach((row, index) => {
    if (!row.id) {
      const code = codes[index]
      if (!code) errors[fieldId(row.key, 'code')] = messages.code
      else if (code.length > 100) errors[fieldId(row.key, 'code')] = messages.codeLong
      else if (codes.indexOf(code) !== index) errors[fieldId(row.key, 'code')] = messages.codeDup
      const keys = row.attributes.filter((pair) => pair.key.trim() || pair.value.trim()).map((pair) => pair.key.trim())
      if (keys.some((key) => !key)) errors[fieldId(row.key, 'attrs')] = messages.attrKey
      else if (new Set(keys).size !== keys.length) errors[fieldId(row.key, 'attrs')] = messages.attrDup
      if (!isWhole(row.initialOnHand, 0)) errors[fieldId(row.key, 'stock')] = isWhole(row.initialOnHand, 0, Infinity) ? messages.stockHigh : messages.stock
    }
    if (!isWhole(row.regularPrice, 1)) errors[fieldId(row.key, 'price')] = isWhole(row.regularPrice, 1, Infinity) ? messages.priceHigh : messages.price
    if (!isWhole(row.maxQuantity, 1, maxPerOrderLimit)) errors[fieldId(row.key, 'max')] = isWhole(row.maxQuantity, 1, Infinity) ? messages.maxHigh : messages.max
  })
  return errors
}

export function skuInput(row: SkuRow): CreateSkuInput {
  const attributes = Object.fromEntries(row.attributes.filter((pair) => pair.key.trim()).map((pair) => [pair.key.trim(), pair.value.trim()]))
  return {
    code: row.code.trim(),
    attributes,
    regular_price: Number(row.regularPrice),
    max_quantity_per_order: Number(row.maxQuantity),
    initial_on_hand: Number(row.initialOnHand),
  }
}

export function createRequest(draft: ProductDraft): CreateProductRequest {
  return {
    name: draft.name.trim(),
    description: draft.description,
    ...(draft.categoryId ? { category_id: draft.categoryId } : {}),
    ...(draft.imageUrl.trim() ? { image_url: draft.imageUrl.trim() } : {}),
    skus: draft.rows.map(skuInput),
  }
}

export function productUpdate(draft: ProductDraft): UpdateProductRequest {
  return { name: draft.name.trim(), description: draft.description, category_id: draft.categoryId || null, image_url: draft.imageUrl.trim() || null }
}

/**
 * The product after an edit save, and the draft to continue from. `updated` is the product response, read before the
 * SKU writes, so their responses (`written`, by row key) go over it; new SKUs go last in the order typed. Rows whose
 * write failed (`failed`, by row key) keep what the admin typed.
 */
export function afterEditSave(updated: CatalogProduct, draft: ProductDraft, written: Map<string, CatalogSku>, failed: Map<string, SkuRow>) {
  const created = draft.rows.flatMap((row) => (!row.id && written.has(row.key) ? [written.get(row.key) as CatalogSku] : []))
  const product: CatalogProduct = { ...updated, skus: [...updated.skus.map((sku) => written.get(sku.id) ?? sku), ...created] }
  const next = draftFromProduct(product)
  next.rows = [...product.skus.map((sku) => failed.get(sku.id) ?? rowFromSku(sku)), ...draft.rows.filter((row) => !row.id && failed.has(row.key))]
  return { product, draft: next }
}

/** Only the fields that changed; null when the saved SKU already matches the row. */
export function skuUpdate(row: SkuRow, saved: CatalogSku): UpdateSkuRequest | null {
  const body: UpdateSkuRequest = {}
  if (Number(row.regularPrice) !== saved.regular_price) body.regular_price = Number(row.regularPrice)
  if (Number(row.maxQuantity) !== saved.max_quantity_per_order) body.max_quantity_per_order = Number(row.maxQuantity)
  if (row.active !== saved.active) body.active = row.active
  return Object.keys(body).length > 0 ? body : null
}
