import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.service'

import type { CatalogProduct, Inventory } from './catalog.type'

export type ProductStock = { onHand: number; reserved: number; available: number; known: boolean }

/**
 * Stock of a product summed over its SKUs. `known` is false if any SKU is missing from `inventoryBySku`
 * (e.g. still loading or inventory API failed), so unknown stock is never treated as 0 / out-of-stock (R04).
 */
export function productStock(product: CatalogProduct, inventoryBySku: Map<string, Inventory>): ProductStock {
  if (product.skus.length === 0) return { onHand: 0, reserved: 0, available: 0, known: true }
  let known = true
  const totals = product.skus.reduce(
    (stock, sku) => {
      const row = inventoryBySku.get(sku.id)
      if (!row) {
        known = false
        return stock
      }
      return {
        onHand: stock.onHand + row.on_hand,
        reserved: stock.reserved + row.reserved,
        available: stock.available + row.available,
      }
    },
    { onHand: 0, reserved: 0, available: 0 },
  )
  return { ...totals, known }
}

/** Lowest current price (running sale included) and highest regular price of the product's SKUs. */
export function priceRange(product: CatalogProduct, salePriceBySku: Map<string, number>): [number, number] | null {
  if (product.skus.length === 0) return null
  const lows = product.skus.map((sku) => Math.min(sku.regular_price, salePriceBySku.get(sku.id) ?? sku.regular_price))
  return [Math.min(...lows), Math.max(...product.skus.map((sku) => sku.regular_price))]
}

/** Sale price of every SKU in a running campaign, keyed by SKU. */
export function liveSalePrices(campaigns: FlashSaleCampaign[]): Map<string, number> {
  return new Map(campaigns.filter((c) => c.status === 'active').flatMap((c) => c.items.map((item) => [item.sku_id, item.sale_price] as const)))
}

export type AdminProductTab = 'all' | 'active' | 'inactive' | 'out'

export const lowStockThreshold = 10

/** Tab membership: "out" is an active product whose known stock has nothing left to sell. */
export function inTab(product: CatalogProduct, stock: ProductStock, tab: AdminProductTab): boolean {
  if (tab === 'active') return product.active
  if (tab === 'inactive') return !product.active
  if (tab === 'out') return product.active && stock.known && stock.available === 0
  return true
}

export type AdminProductKpis = { active: number; total: number; skus: number; held: number; low: number; inSale: number }

export function adminProductKpis(products: CatalogProduct[], stockOf: (product: CatalogProduct) => ProductStock, saleSkus: Set<string>): AdminProductKpis {
  return products.reduce<AdminProductKpis>((kpis, product) => {
    const stock = stockOf(product)
    return {
      active: kpis.active + (product.active ? 1 : 0),
      total: kpis.total + 1,
      skus: kpis.skus + product.skus.length,
      held: kpis.held + stock.reserved,
      low: kpis.low + (product.active && stock.known && stock.available < lowStockThreshold ? 1 : 0),
      inSale: kpis.inSale + (product.skus.some((sku) => saleSkus.has(sku.id)) ? 1 : 0),
    }
  }, { active: 0, total: 0, skus: 0, held: 0, low: 0, inSale: 0 })
}
