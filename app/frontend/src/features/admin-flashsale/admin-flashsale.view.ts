import type { FlashSaleCampaign, FlashSaleStatus } from '@/features/flashsale/flashsale.type'
import { quotaView } from '@/features/flashsale/flashsale.view'
import { formatClock, formatDayMonth, formatDate } from '@/lib/format'

export type AdminSaleTab = 'all' | FlashSaleStatus

export const adminSaleTabs: { id: AdminSaleTab; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'draft', label: 'Nháp' },
  { id: 'scheduled', label: 'Đã lên lịch' },
  { id: 'active', label: 'Đang diễn ra' },
  { id: 'stopped', label: 'Đã dừng' },
  { id: 'ended', label: 'Đã kết thúc' },
]

/** List order: running first, then what is about to run, then work in progress, then closed campaigns. */
const statusRank: Record<FlashSaleStatus, number> = { active: 0, scheduled: 1, draft: 2, stopped: 3, ended: 4 }

export type CampaignQuota = { sold: number; total: number; held: number }

/** Confirmed (sold) and pending-checkout (held) suất summed over a campaign's SKUs. */
export function campaignQuota(campaign: FlashSaleCampaign): CampaignQuota {
  return campaign.items.reduce<CampaignQuota>((sum, item) => {
    const view = quotaView(item)
    return { sold: sum.sold + view.sold, total: sum.total + view.total, held: sum.held + (view.total - view.sold - view.remaining) }
  }, { sold: 0, total: 0, held: 0 })
}

/** Sales counters only mean something once a campaign has opened. */
export function hasSales(status: FlashSaleStatus): boolean {
  return status === 'active' || status === 'stopped' || status === 'ended'
}

export function rowActionLabel(status: FlashSaleStatus): string {
  if (status === 'active') return 'Theo dõi'
  if (status === 'draft') return 'Sửa'
  return 'Xem'
}

export function statusNote(status: FlashSaleStatus): string | null {
  if (status === 'scheduled') return 'Đã khóa giá và suất'
  if (status === 'draft') return 'Khách chưa thấy'
  return null
}

/** `20:00 – 22:00`, with the end day added when the window crosses midnight. */
export function windowClock(campaign: FlashSaleCampaign, timeZone?: string): string {
  const sameDay = formatDate(campaign.starts_at, timeZone) === formatDate(campaign.ends_at, timeZone)
  const end = sameDay ? formatClock(campaign.ends_at, timeZone) : `${formatClock(campaign.ends_at, timeZone)}, ${formatDayMonth(campaign.ends_at, timeZone)}`
  return `${formatClock(campaign.starts_at, timeZone)} – ${end}`
}

/** `2026-11` in the viewer's calendar, for the month filter. */
export function monthKey(isoString: string, timeZone?: string): string {
  const date = new Date(isoString)
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(date)
  return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}`
}

export function monthOptions(campaigns: FlashSaleCampaign[], timeZone?: string): { key: string; label: string }[] {
  const keys = [...new Set(campaigns.map((campaign) => monthKey(campaign.starts_at, timeZone)))].sort().reverse()
  return keys.map((key) => ({ key, label: `Tháng ${Number(key.slice(5))}/${key.slice(0, 4)}` }))
}

export type CampaignFilter = { tab: AdminSaleTab; query: string; month: string }

/** Drops a month that no loaded campaign is in any more (after a reload or a date edit), so the select and the list agree. */
export function effectiveFilter(campaigns: FlashSaleCampaign[], filter: CampaignFilter, timeZone?: string): CampaignFilter {
  if (!filter.month || campaigns.some((campaign) => monthKey(campaign.starts_at, timeZone) === filter.month)) return filter
  return { ...filter, month: '' }
}

/** NFC first, so text typed with a combining-mark Vietnamese input method still matches stored names. */
const searchable = (text: string) => text.normalize('NFC').toLocaleLowerCase('vi')

export function filterCampaigns(campaigns: FlashSaleCampaign[], { tab, query, month }: CampaignFilter, timeZone?: string): FlashSaleCampaign[] {
  const needle = searchable(query.trim())
  return campaigns
    .filter((campaign) =>
      (tab === 'all' || campaign.status === tab) &&
      (!month || monthKey(campaign.starts_at, timeZone) === month) &&
      (!needle || searchable(campaign.name).includes(needle)))
    .sort((a, b) => statusRank[a.status] - statusRank[b.status])
}

export function tabCount(campaigns: FlashSaleCampaign[], tab: AdminSaleTab): number {
  return tab === 'all' ? campaigns.length : campaigns.filter((campaign) => campaign.status === tab).length
}
