import type { CatalogSku } from './catalog.type'

export type VariantDimension = { key: string; label: string; values: string[] }

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : null)

/**
 * Attribute rows ("Màu", "Kích cỡ") when every SKU has the same text attributes, in the first SKU's key order.
 * Returns null when SKUs cannot be split that way; the page then lists whole SKUs instead.
 */
export function variantDimensions(skus: CatalogSku[]): VariantDimension[] | null {
  if (skus.length < 2) return null
  const keys = Object.keys(skus[0].attributes ?? {})
  if (keys.length === 0) return null
  const sameShape = skus.every((sku) => {
    const own = Object.keys(sku.attributes ?? {})
    return own.length === keys.length && keys.every((key) => text(sku.attributes?.[key]) !== null)
  })
  if (!sameShape) return null
  return keys.map((key) => ({
    key,
    label: key.charAt(0).toLocaleUpperCase('vi') + key.slice(1),
    values: [...new Set(skus.map((sku) => text(sku.attributes?.[key])!))],
  }))
}

const valueOf = (sku: CatalogSku, key: string) => text(sku.attributes?.[key])

/** A value is offered when some SKU has it together with the values already chosen in the rows above it. */
export function isValueAvailable(skus: CatalogSku[], dimensions: VariantDimension[], selected: CatalogSku, index: number, value: string): boolean {
  const above = dimensions.slice(0, index)
  return skus.some((sku) => valueOf(sku, dimensions[index].key) === value && above.every((d) => valueOf(sku, d.key) === valueOf(selected, d.key)))
}

/** The SKU picked by choosing `value` in row `index`: keep the rows above, prefer the current rows below. */
export function pickVariant(skus: CatalogSku[], dimensions: VariantDimension[], selected: CatalogSku, index: number, value: string): CatalogSku {
  const candidates = skus.filter((sku) =>
    valueOf(sku, dimensions[index].key) === value && dimensions.slice(0, index).every((d) => valueOf(sku, d.key) === valueOf(selected, d.key)))
  const pool = candidates.length > 0 ? candidates : skus.filter((sku) => valueOf(sku, dimensions[index].key) === value)
  const below = dimensions.slice(index + 1)
  const score = (sku: CatalogSku) => below.filter((d) => valueOf(sku, d.key) === valueOf(selected, d.key)).length
  return pool.reduce((best, sku) => (score(sku) > score(best) ? sku : best), pool[0] ?? selected)
}
