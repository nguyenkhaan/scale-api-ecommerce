import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { CountdownBoxes } from '@/features/flashsale/components/CountdownBoxes'
import { FlashSaleCampaignRow } from '@/features/flashsale/components/FlashSaleCampaignRow'
import { FlashSaleSkuCard } from '@/features/flashsale/components/FlashSaleSkuCard'
import { FlashSaleDetailView } from '@/features/flashsale/pages/FlashSaleDetailPage'
import { FlashSalesPageView, type FlashSalesPageViewProps } from '@/features/flashsale/pages/FlashSalesPage'
import { campaignKind, groupCampaigns } from '@/features/flashsale/flashsale.view'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'
import type { FlashSaleItem } from '@/features/flashsale/flashsale.service'

const item = (overrides: Partial<FlashSaleItem> = {}): FlashSaleItem => ({
  id: 'item-1',
  sku_id: 's1',
  sku_code: 'AT-DEN-M',
  product_name: 'Áo thun',
  regular_price: 199000,
  sale_price: 129000,
  quota_total: 10,
  purchase_limit: 2,
  product_id: 'p1',
  image_url: null,
  quota_sold: 3,
  quota_remaining: 6,
  ...overrides,
})

const campaign = (status: FlashSaleCampaign['status'], overrides: Partial<FlashSaleCampaign> = {}): FlashSaleCampaign => ({
  id: `campaign-${status}`,
  name: 'Flash Sale 11.11',
  status,
  starts_at: '2099-11-11T10:00:00Z',
  ends_at: '2099-11-11T12:00:00Z',
  items: [item()],
  ...overrides,
})

const emptySales: FlashSalesPageViewProps['sales'] = {
  items: [],
  loading: false,
  loadingMore: false,
  error: null,
  hasMore: false,
  reload: async () => {},
  loadMore: async () => {},
}

const page = (sales: Partial<FlashSalesPageViewProps['sales']>, tab: FlashSalesPageViewProps['tab'] = 'all') =>
  renderToStaticMarkup(<MemoryRouter><FlashSalesPageView sales={{ ...emptySales, ...sales }} tab={tab} onTabChange={() => {}} /></MemoryRouter>)

describe('campaign grouping', () => {
  it('reads active as live, scheduled as upcoming and everything else as ended', () => {
    expect([campaignKind('active'), campaignKind('scheduled'), campaignKind('ended'), campaignKind('stopped')]).toEqual(['live', 'upcoming', 'ended', 'ended'])
    const groups = groupCampaigns([
      campaign('scheduled', { id: 'late', starts_at: '2099-12-01T10:00:00Z' }),
      campaign('scheduled', { id: 'soon', starts_at: '2099-11-01T10:00:00Z' }),
      campaign('active'),
    ])
    expect(groups.live.map((c) => c.id)).toEqual(['campaign-active'])
    expect(groups.upcoming.map((c) => c.id)).toEqual(['soon', 'late'])
  })
})

describe('FlashSalesPageView', () => {
  it('renders loading, empty and retryable error states with common feedback', () => {
    expect(page({ loading: true })).toContain('role="status"')
    expect(page({})).toContain('Hiện tại không có chương trình Flash Sale nào.')
    const error = page({ error: 'Không thể tải flash sale.' })
    expect(error).toContain('role="alert"')
    expect(error).toContain('Thử lại')
  })

  it('lists live campaigns before upcoming ones and counts each state in the tabs', () => {
    const markup = page({ items: [campaign('scheduled'), campaign('active')] })
    expect(markup.indexOf('group-live')).toBeLessThan(markup.indexOf('group-upcoming'))
    expect(markup).toContain('Tất cả<span class="count">2</span>')
    expect(markup).toContain('Đang diễn ra<span class="count">1</span>')
    expect(page({ items: [campaign('scheduled'), campaign('active')] }, 'upcoming')).not.toContain('group-live')
  })
})

describe('FlashSaleCampaignRow', () => {
  const row = (status: FlashSaleCampaign['status']) => renderToStaticMarkup(<MemoryRouter><FlashSaleCampaignRow campaign={campaign(status)} /></MemoryRouter>)

  it('shows the sold quota and a countdown for a live campaign and links to its page', () => {
    const markup = row('active')
    expect(markup).toContain('3/10 suất đã bán')
    expect(markup).toContain('role="timer"')
    expect(markup).toContain('href="/flash-sales/campaign-active"')
  })

  it('shows when a far upcoming campaign opens instead of a countdown', () => {
    const markup = row('scheduled')
    expect(markup).toContain('1 sản phẩm · 10 suất')
    expect(markup).toContain('Mở lúc')
    expect(markup).not.toContain('role="timer"')
  })
})

describe('FlashSaleSkuCard', () => {
  const card = (kind: 'live' | 'upcoming' | 'ended', overrides: Partial<FlashSaleItem> = {}) =>
    renderToStaticMarkup(<MemoryRouter><FlashSaleSkuCard item={item(overrides)} kind={kind} startsAt="2099-11-11T10:00:00Z" busy={false} onBuy={() => {}} /></MemoryRouter>)

  it('sells a live SKU at its sale price within the purchase limit', () => {
    const markup = card('live')
    expect(markup).toContain('129.000')
    expect(markup).toContain('199.000')
    expect(markup).toContain('Tối đa 2 sản phẩm/tài khoản')
    expect(markup).toContain('Mua ngay')
  })

  it('disables buying once the quota is gone and never offers it before or after the window', () => {
    expect(card('live', { quota_sold: 10, quota_remaining: 0 })).toContain('Đã hết suất')
    expect(card('upcoming')).not.toContain('Mua ngay')
    expect(card('upcoming')).toContain('10 suất mở bán')
    const ended = card('ended')
    expect(ended).not.toContain('Mua ngay')
    expect(ended).toContain('Giá thường hiện tại')
  })
})

describe('FlashSaleDetailView', () => {
  it('shows the window, SKU count and the closed notice for an ended campaign', () => {
    const markup = renderToStaticMarkup(<MemoryRouter><FlashSaleDetailView campaign={campaign('ended')} busySkuId={null} onBuy={() => {}} /></MemoryRouter>)
    expect(markup).toContain('Sản phẩm tham gia')
    expect(markup).toContain('1 SKU')
    expect(markup).toContain('Chương trình đã kết thúc')
    expect(markup).toContain('cat-hero-closed')
  })
})

describe('CountdownBoxes', () => {
  it('keeps timer updates out of the screen-reader announcement queue', () => {
    const markup = renderToStaticMarkup(<CountdownBoxes target="2099-11-11T12:00:00Z" />)
    expect(markup).toContain('role="timer"')
    expect(markup).toContain('aria-live="off"')
  })
})
