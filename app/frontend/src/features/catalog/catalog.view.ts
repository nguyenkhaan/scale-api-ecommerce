import { discountPercent } from '@/features/flashsale/flashsale.view'

import { activeSkus } from './catalog.hook'
import type { CatalogCategory, CatalogProduct, CatalogSku } from './catalog.type'

/** Human label for a SKU from its attribute values ("black, M"), falling back to the SKU code. */
export function skuLabel(sku: CatalogSku): string {
  const values = Object.values(sku.attributes ?? {}).filter((value) => typeof value === 'string' || typeof value === 'number')
  return values.length > 0 ? values.join(', ') : sku.code
}

export type CardPrice = {
  price: number
  regularPrice: number
  discount: number
  onSale: boolean
  endsAt?: string
}

/**
 * The price a card shows: the cheapest running flash sale offer among active SKUs, otherwise the cheapest regular
 * price. Display only; the preview and checkout re-quote every line on the server.
 */
export function cardPrice(product: CatalogProduct): CardPrice | null {
  const skus = activeSkus(product)
  if (skus.length === 0) return null
  const offers = skus.filter((sku) => sku.current_offer)
  if (offers.length > 0) {
    const best = offers.reduce((a, b) => (b.current_offer!.price < a.current_offer!.price ? b : a))
    const offer = best.current_offer!
    return {
      price: offer.price,
      regularPrice: best.regular_price,
      discount: discountPercent(offer.price, best.regular_price),
      onSale: true,
      endsAt: offer.ends_at,
    }
  }
  const cheapest = skus.reduce((a, b) => (b.regular_price < a.regular_price ? b : a))
  return { price: cheapest.regular_price, regularPrice: cheapest.regular_price, discount: 0, onSale: false }
}

const categoryIcons: Record<string, string> = {
  'dien-tu': 'cat-electronics',
  'thoi-trang': 'cat-fashion',
  'gia-dung': 'cat-home',
  'lam-dep': 'cat-beauty',
  'phu-kien': 'cat-accessory',
}

const featuredOrder = ['thoi-trang', 'dien-tu', 'gia-dung', 'lam-dep', 'phu-kien']

/** Storefront order: the featured departments first (as in the v2 design), then the rest by name. */
export function sortCategories(categories: CatalogCategory[]): CatalogCategory[] {
  const rank = (slug: string) => {
    const index = featuredOrder.indexOf(slug)
    return index === -1 ? featuredOrder.length : index
  }
  return [...categories].sort((a, b) => rank(a.slug) - rank(b.slug) || a.name.localeCompare(b.name, 'vi'))
}

/** Decorative icon for a category slug; unknown slugs share a neutral icon. */
export function categoryIcon(slug: string): string {
  return `/img/${categoryIcons[slug] ?? 'cat-accessory'}.svg`
}

export function categoryNames(categories: CatalogCategory[] | undefined): Map<string, string> {
  return new Map((categories ?? []).map((category) => [category.id, category.name]))
}

const maxBuyBoxQuantity = 99

/** Effective per-order quantity limit matching backend cart upsert rules (R05). */
export function buyBoxQuantityLimit(sku: CatalogSku, source: 'flash_sale' | 'regular'): number {
  const regularLimit = sku.max_quantity_per_order ? Math.min(maxBuyBoxQuantity, sku.max_quantity_per_order) : maxBuyBoxQuantity
  if (source === 'flash_sale' && sku.current_offer) {
    return Math.min(regularLimit, sku.current_offer.purchase_limit)
  }
  return regularLimit
}
