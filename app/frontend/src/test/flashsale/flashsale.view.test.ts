import { describe, expect, it } from 'bun:test'

import type { FlashSaleCampaign, FlashSaleItem } from '@/features/flashsale/flashsale.service'
import { campaignSummary, discountPercent, quotaView, scheduleOrder } from '@/features/flashsale/flashsale.view'

const item = (overrides: Partial<FlashSaleItem> = {}): FlashSaleItem => ({
  id: 'i1', sku_id: 's1', sku_code: 'AO-S', product_name: 'Áo', regular_price: 200000, sale_price: 130000,
  quota_total: 50, purchase_limit: 2, product_id: 'p1', image_url: null, quota_sold: 10, quota_remaining: 35, ...overrides,
})

const campaign = (status: FlashSaleCampaign['status'], startsAt: string, items: FlashSaleItem[] = [item()]): FlashSaleCampaign => ({
  id: `${status}-${startsAt}`, name: status, status, starts_at: startsAt, ends_at: '2099-01-01T00:00:00Z', items,
})

describe('discountPercent', () => {
  it('rounds the real discount and never reports a negative one', () => {
    expect(discountPercent(130000, 200000)).toBe(35)
    expect(discountPercent(200000, 200000)).toBe(0)
    expect(discountPercent(250000, 200000)).toBe(0)
    expect(discountPercent(1, 0)).toBe(0)
  })
})

describe('quotaView', () => {
  it('reports sold separately from what is still available after held suất', () => {
    expect(quotaView(item())).toEqual({ sold: 10, total: 50, remaining: 35, claimedPercent: 30, state: 'open' })
  })

  it('warns when 85% of the quota is claimed', () => {
    expect(quotaView(item({ quota_sold: 40, quota_remaining: 7 })).state).toBe('almost-gone')
  })

  it('distinguishes a quota held by pending orders from a sold-out one', () => {
    expect(quotaView(item({ quota_sold: 45, quota_remaining: 0 })).state).toBe('held-out')
    expect(quotaView(item({ quota_sold: 50, quota_remaining: 0 })).state).toBe('sold-out')
  })

  it('clamps inconsistent counters instead of showing negative numbers', () => {
    expect(quotaView(item({ quota_sold: 60, quota_remaining: 5 }))).toMatchObject({ sold: 50, remaining: 0, state: 'sold-out' })
  })
})

describe('campaignSummary', () => {
  it('adds up sold and total quota and keeps the largest discount', () => {
    const summary = campaignSummary(campaign('active', '2026-01-01T00:00:00Z', [item(), item({ id: 'i2', sale_price: 100000, quota_sold: 2, quota_total: 20, quota_remaining: 18 })]))
    expect(summary).toEqual({ maxDiscount: 50, sold: 12, total: 70 })
  })
})

describe('scheduleOrder', () => {
  it('puts the live campaign first, then upcoming by start time, and hides drafts and stopped ones', () => {
    const ordered = scheduleOrder([
      campaign('scheduled', '2026-12-02T00:00:00Z'),
      campaign('ended', '2026-11-01T00:00:00Z'),
      campaign('stopped', '2026-11-20T00:00:00Z'),
      campaign('active', '2026-11-28T00:00:00Z'),
      campaign('scheduled', '2026-12-01T00:00:00Z'),
    ])
    expect(ordered.map((entry) => `${entry.status}@${entry.starts_at.slice(5, 10)}`)).toEqual([
      'active@11-28', 'scheduled@12-01', 'scheduled@12-02', 'ended@11-01',
    ])
  })
})
