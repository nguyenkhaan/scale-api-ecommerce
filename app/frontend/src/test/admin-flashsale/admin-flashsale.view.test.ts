import { describe, expect, it } from 'bun:test'

import {
  campaignQuota,
  effectiveFilter,
  filterCampaigns,
  hasSales,
  monthOptions,
  rowActionLabel,
  statusNote,
  tabCount,
  windowClock,
} from '@/features/admin-flashsale/admin-flashsale.view'
import type { FlashSaleCampaign, FlashSaleItem } from '@/features/flashsale/flashsale.type'
import { formatClock } from '@/lib/format'

const item = (quota_total: number, quota_sold: number, quota_remaining: number): FlashSaleItem => ({
  id: `i-${quota_total}-${quota_sold}`,
  sku_id: 's1',
  sku_code: 'AO-S',
  product_name: 'Áo thun',
  regular_price: 199000,
  sale_price: 129000,
  quota_total,
  purchase_limit: 2,
  product_id: 'p1',
  image_url: null,
  quota_sold,
  quota_remaining,
})

const campaign = (id: string, status: FlashSaleCampaign['status'], name: string, startsAt: string): FlashSaleCampaign => ({
  id,
  name,
  status,
  starts_at: startsAt,
  ends_at: startsAt,
  items: [item(50, 31, 13), item(20, 17, 0)],
})

const campaigns = [
  campaign('ended', 'ended', 'Flash Sale 9.9', '2026-09-09T13:00:00Z'),
  campaign('draft', 'draft', 'Flash Sale 11.11', '2026-11-11T13:00:00Z'),
  campaign('live', 'active', 'Flash Sale 10.10', '2026-10-10T13:00:00Z'),
  campaign('sched', 'scheduled', 'Flash Sale cuối tuần', '2026-10-11T13:00:00Z'),
]

describe('admin flash sale list view', () => {
  it('splits a campaign quota into sold and suất held by unpaid orders', () => {
    expect(campaignQuota(campaigns[2])).toEqual({ sold: 48, total: 70, held: 9 })
  })

  it('orders running campaigns first and filters by tab, name and month', () => {
    const all = { tab: 'all' as const, query: '', month: '' }
    expect(filterCampaigns(campaigns, all).map((c) => c.id)).toEqual(['live', 'sched', 'draft', 'ended'])
    expect(filterCampaigns(campaigns, { ...all, tab: 'draft' }).map((c) => c.id)).toEqual(['draft'])
    expect(filterCampaigns(campaigns, { ...all, query: 'CUỐI' }).map((c) => c.id)).toEqual(['sched'])
    expect(filterCampaigns(campaigns, { ...all, month: '2026-10' }).map((c) => c.id)).toEqual(['live', 'sched'])
    expect(tabCount(campaigns, 'all')).toBe(4)
    expect(tabCount(campaigns, 'stopped')).toBe(0)
  })

  it('matches names typed with combining marks and forgets a month no campaign is in', () => {
    const all = { tab: 'all' as const, query: '', month: '' }
    expect(filterCampaigns(campaigns, { ...all, query: 'cuối'.normalize('NFD') }).map((c) => c.id)).toEqual(['sched'])
    expect(effectiveFilter(campaigns, { ...all, month: '2026-08' }).month).toBe('')
    expect(effectiveFilter(campaigns, { ...all, month: '2026-10' }).month).toBe('2026-10')
  })

  it('adds the end day when a sale window crosses midnight', () => {
    const local = (day: number, hour: number) => new Date(2026, 10, day, hour, 0).toISOString()
    const sameDay = { ...campaigns[0], starts_at: local(28, 20), ends_at: local(28, 22) }
    const overnight = { ...campaigns[0], starts_at: local(28, 22), ends_at: local(29, 1) }
    expect(windowClock(sameDay)).toBe(`${formatClock(sameDay.starts_at)} – ${formatClock(sameDay.ends_at)}`)
    expect(windowClock(overnight)).toBe(`${formatClock(overnight.starts_at)} – ${formatClock(overnight.ends_at)}, 29/11`)
  })

  it('offers months newest first', () => {
    expect(monthOptions(campaigns).map((m) => m.label)).toEqual(['Tháng 11/2026', 'Tháng 10/2026', 'Tháng 9/2026'])
  })

  it('labels row actions and notes by state', () => {
    expect(rowActionLabel('active')).toBe('Theo dõi')
    expect(rowActionLabel('draft')).toBe('Sửa')
    expect(rowActionLabel('ended')).toBe('Xem')
    expect(statusNote('scheduled')).toBe('Đã khóa giá và suất')
    expect(statusNote('active')).toBeNull()
    expect(hasSales('scheduled')).toBe(false)
    expect(hasSales('stopped')).toBe(true)
  })
})
