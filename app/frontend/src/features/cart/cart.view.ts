import type { CartItem } from './cart.type'

export type CartGroup = {
  key: string
  source: CartItem['price_source']
  title: string
  /** When the group's sale ends, for "Kết thúc 22:00"; absent for regular lines. */
  endsAt?: string
  items: CartItem[]
}

/** Flash sale lines grouped by campaign (in cart order), then one regular-price group, as in the v2 cart. */
export function cartGroups(items: CartItem[]): CartGroup[] {
  const flash = new Map<string, CartGroup>()
  const regular: CartItem[] = []
  for (const item of items) {
    if (item.price_source !== 'flash_sale') {
      regular.push(item)
      continue
    }
    const title = item.campaign_name ?? 'Giá flash sale'
    const group = flash.get(title) ?? { key: `sale:${title}`, source: 'flash_sale', title, endsAt: item.sale_ends_at ?? undefined, items: [] }
    group.items.push(item)
    flash.set(title, group)
  }
  const groups = [...flash.values()]
  if (regular.length > 0) groups.push({ key: 'regular', source: 'regular', title: 'Giá thường', items: regular })
  return groups
}

export type ReferenceSummary = { lines: number; subtotal: number; discount: number; total: number }

/**
 * Reference totals of the selected lines: regular-price subtotal, flash sale saving and what the lines cost now.
 * Display only; the preview re-quotes every line and is the first authoritative total.
 */
export function referenceSummary(selected: CartItem[]): ReferenceSummary {
  return selected.reduce<ReferenceSummary>((summary, item) => {
    const regular = (item.regular_price ?? item.reference_unit_price) * item.quantity
    const now = item.reference_unit_price * item.quantity
    return {
      lines: summary.lines + 1,
      subtotal: summary.subtotal + regular,
      discount: summary.discount + Math.max(0, regular - now),
      total: summary.total + now,
    }
  }, { lines: 0, subtotal: 0, discount: 0, total: 0 })
}

/** "Đen / M" from the SKU attributes, or "" when the SKU has none. */
export function variantText(item: CartItem): string {
  return Object.values(item.sku_attributes ?? {}).filter((value) => typeof value === 'string' || typeof value === 'number').join(' / ')
}
