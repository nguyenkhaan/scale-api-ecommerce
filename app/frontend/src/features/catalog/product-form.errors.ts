import { isCatalogApiError } from './catalog.service'
import { fieldId, messages, type FormErrors, type RowField, type SkuRow } from './product-form.logic'

const rowFields: Record<string, RowField> = {
  code: 'code',
  attributes: 'attrs',
  regular_price: 'price',
  max_quantity_per_order: 'max',
  initial_on_hand: 'stock',
}
const rowFieldOrder: RowField[] = ['code', 'attrs', 'price', 'max', 'stock']

function rowMessage(field: RowField, reason: string): string {
  if (field === 'code') return reason.includes('unique') ? messages.codeDup : reason.includes('at most') ? messages.codeLong : messages.code
  if (field === 'attrs') return 'Thuộc tính không hợp lệ'
  return { price: messages.price, max: messages.max, stock: messages.stock }[field]
}

const productFields: Record<string, [id: string, message: (reason: string) => string]> = {
  name: ['pf-name', (reason) => (reason.includes('at most') ? messages.nameLong : messages.name)],
  description: ['pf-desc', () => messages.descLong],
  image_url: ['pf-img', () => messages.image],
  category_id: ['pf-cat', () => 'Danh mục không hợp lệ'],
}

export type SaveFailure = { errors: FormErrors; general: string | null }

/**
 * Puts an API failure on the controls it concerns. `rowFor` resolves the SKU row of a violation: its index in a create
 * request (`skus[2].code`), or `null` for the single SKU being written (`sku.code`, or a duplicate-code conflict).
 */
export function describeSaveFailure(error: unknown, rowFor: (index: number | null) => SkuRow | undefined): SaveFailure {
  if (!isCatalogApiError(error)) return { errors: {}, general: 'Không thể kết nối máy chủ. Kiểm tra mạng rồi thử lại.' }
  if (error.status === 401 || error.status === 403) {
    return { errors: {}, general: 'Phiên quản trị hết hạn hoặc tài khoản không có quyền. Hãy đăng nhập lại.' }
  }
  if (error.code === 'SKU_CODE_ALREADY_EXISTS') {
    const row = rowFor(null)
    return row ? { errors: { [fieldId(row.key, 'code')]: messages.codeTaken }, general: null } : { errors: {}, general: 'Có mã SKU đã tồn tại; hãy đổi mã khác.' }
  }
  const errors: FormErrors = {}
  let unclaimed = 0
  for (const violation of error.violations) {
    // `skus[2].code` (create), `sku.code` (add SKU) or a bare `regular_price` (update SKU).
    const indexed = /^(?:skus\[(\d+)\]\.|sku\.)?(\w+)$/.exec(violation.field)
    const row = indexed ? rowFor(indexed[1] === undefined ? null : Number(indexed[1])) : undefined
    const field = indexed ? rowFields[indexed[2]] : undefined
    const product = productFields[violation.field]
    if (row && field) errors[fieldId(row.key, field)] = rowMessage(field, violation.reason)
    else if (product) errors[product[0]] = product[1](violation.reason)
    else unclaimed += 1
  }
  const general = unclaimed > 0 || Object.keys(errors).length === 0 ? `Chưa lưu được (${error.code}). Kiểm tra dữ liệu rồi thử lại.` : null
  return { errors, general }
}

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('vi') + text.slice(1)

/** Error summary entries in reading order, each linking to its control ("Dòng 3: mã SKU đã tồn tại"). */
export function summaryItems(errors: FormErrors, rows: SkuRow[]): { id: string; text: string }[] {
  const items = ['pf-name', 'pf-cat', 'pf-desc', 'pf-img'].filter((id) => errors[id]).map((id) => ({ id, text: errors[id] }))
  rows.forEach((row, index) => {
    for (const field of rowFieldOrder) {
      const id = fieldId(row.key, field)
      if (errors[id]) items.push({ id, text: `Dòng ${index + 1}: ${lowerFirst(errors[id])}` })
    }
  })
  return items
}
