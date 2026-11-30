import type { FlashSaleCampaign, FlashSaleItem } from './flashsale.service'

/** Whole-percent discount for a badge such as "-35%"; 0 when there is no real discount. */
export function discountPercent(salePrice: number, regularPrice: number): number {
  if (regularPrice <= 0 || salePrice >= regularPrice) return 0
  return Math.round((1 - salePrice / regularPrice) * 100)
}

export type QuotaState = 'open' | 'almost-gone' | 'held-out' | 'sold-out'

export type QuotaView = {
  sold: number
  total: number
  remaining: number
  /** Share of the quota already claimed (sold + held), 0–100, for the progress track. */
  claimedPercent: number
  state: QuotaState
}

type QuotaCounters = Pick<FlashSaleItem, 'quota_total' | 'quota_sold' | 'quota_remaining'>

/**
 * Display-only quota summary. "Đã bán" counts confirmed orders only; the remaining quota from the server also excludes suất
 * held by pending orders, which can come back when those orders expire ("held-out"). Checkout re-checks quota under lock.
 */
export function quotaView(item: QuotaCounters): QuotaView {
  const total = Math.max(0, item.quota_total)
  const sold = Math.min(total, Math.max(0, item.quota_sold))
  const remaining = Math.min(total - sold, Math.max(0, item.quota_remaining))
  const claimed = total - remaining
  const claimedPercent = total === 0 ? 100 : Math.round((claimed / total) * 100)
  let state: QuotaState = 'open'
  if (remaining === 0) state = sold >= total ? 'sold-out' : 'held-out'
  else if (claimedPercent >= 85) state = 'almost-gone'
  return { sold, total, remaining, claimedPercent, state }
}

export function activeCampaigns(campaigns: FlashSaleCampaign[]): FlashSaleCampaign[] {
  return campaigns.filter((campaign) => campaign.status === 'active')
}

export type CampaignSummary = { maxDiscount: number; sold: number; total: number }

export function campaignSummary(campaign: FlashSaleCampaign): CampaignSummary {
  return campaign.items.reduce<CampaignSummary>(
    (summary, item) => ({
      maxDiscount: Math.max(summary.maxDiscount, discountPercent(item.sale_price, item.regular_price)),
      sold: summary.sold + Math.min(item.quota_total, item.quota_sold),
      total: summary.total + item.quota_total,
    }),
    { maxDiscount: 0, sold: 0, total: 0 },
  )
}

export type CampaignKind = 'live' | 'upcoming' | 'ended'

/** How a public campaign reads to customers: running, not yet open, or closed (ended or stopped). */
export function campaignKind(status: FlashSaleCampaign['status']): CampaignKind {
  if (status === 'active') return 'live'
  if (status === 'scheduled') return 'upcoming'
  return 'ended'
}

/** Campaigns grouped for the list page: live first, upcoming by start, ended newest first. */
export function groupCampaigns(campaigns: FlashSaleCampaign[]): Record<CampaignKind, FlashSaleCampaign[]> {
  const groups: Record<CampaignKind, FlashSaleCampaign[]> = { live: [], upcoming: [], ended: [] }
  for (const campaign of campaigns) groups[campaignKind(campaign.status)].push(campaign)
  groups.upcoming.sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  groups.ended.sort((a, b) => b.ends_at.localeCompare(a.ends_at))
  return groups
}

/** Campaigns for the "Lịch hôm nay" side panel: live first, then upcoming by start, then the latest ended. */
export function scheduleOrder(campaigns: FlashSaleCampaign[], limit = 4): FlashSaleCampaign[] {
  const rank = { active: 0, scheduled: 1, ended: 2, stopped: 3, draft: 4 } as const
  return [...campaigns]
    .filter((campaign) => campaign.status !== 'draft' && campaign.status !== 'stopped')
    .sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
      const byStart = a.starts_at.localeCompare(b.starts_at)
      return a.status === 'ended' ? -byStart : byStart
    })
    .slice(0, limit)
}
