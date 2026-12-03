import { describe, expect, it } from 'bun:test'
import { ApiError } from '@/lib/api-error'
import { fieldMessages } from '@/lib/violation-messages'
import { adminActionsFor, describeAdminFailure } from '@/features/admin-flashsale/admin-flashsale.logic'
import { buildRequest, emptyForm, isClaimedField, type CampaignForm } from '@/features/admin-flashsale/campaign-form'

const valid = (): CampaignForm => ({
  name: 'Giờ vàng',
  startsAt: '2026-11-11T10:00',
  endsAt: '2026-11-11T12:00',
  items: [{ sku_id: 's1', sale_price: '500', quota_total: '10', purchase_limit: '2' }],
})

describe('adminActionsFor', () => {
  it('allows the right actions per status', () => {
    expect(adminActionsFor('draft')).toEqual(['edit', 'schedule'])
    expect(adminActionsFor('scheduled')).toEqual(['cancel_schedule'])
    expect(adminActionsFor('active')).toEqual(['stop'])
    expect(adminActionsFor('ended')).toEqual([])
    expect(adminActionsFor('stopped')).toEqual([])
  })
})

describe('describeAdminFailure', () => {
  it('maps overlap and state conflict to clear messages', () => {
    const overlap = describeAdminFailure(new ApiError({ status: 409, code: 'SALE_SCHEDULE_OVERLAP' }))
    expect(overlap.text).toContain('trùng khung giờ')
    const conflict = describeAdminFailure(new ApiError({ status: 409, code: 'STATE_TRANSITION_CONFLICT' }))
    expect(conflict.stateConflict).toBe(true)
    expect(conflict.text).not.toContain('thời gian kết thúc đã qua')
    expect(conflict.text).not.toContain('STATE_TRANSITION_CONFLICT')
  })

  it('explains each flash sale conflict separately', () => {
    const cases = [
      ['SALE_WINDOW_ENDED', 'thời gian kết thúc'],
      ['SALE_NOT_DRAFT', 'bản nháp'],
      ['SALE_ITEM_IN_USE', 'giỏ hàng'],
      ['SALE_QUOTA_BELOW_COMMITTED', 'đang giữ hoặc đã bán'],
      ['SALE_CANNOT_CANCEL_SCHEDULE', 'hủy lịch'],
      ['SALE_CANNOT_STOP', 'dừng'],
    ] as const
    for (const [code, message] of cases) {
      expect(describeAdminFailure(new ApiError({ status: 409, code })).text).toContain(message)
    }
  })

  it('marks authentication failures for login recovery', () => {
    const failure = describeAdminFailure(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }))
    expect(failure.requiresLogin).toBe(true)
    expect(failure.stateConflict).toBe(false)
  })
})

describe('buildRequest', () => {
  it('builds an ISO request for a valid form', () => {
    const result = buildRequest(valid(), () => 1000)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.request.items[0]).toEqual({ sku_id: 's1', sale_price: 500, quota_total: 10, purchase_limit: 2 })
      expect(result.request.starts_at).toBe(new Date('2026-11-11T10:00').toISOString())
    }
  })

  it('reports violations on the matching fields', () => {
    const result = buildRequest(emptyForm(), () => undefined)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      const fields = result.violations.map((v) => v.field)
      expect(fields).toContain('name')
      expect(fields).toContain('starts_at')
      expect(fields).toContain('items[0].sku_id')
      expect(fieldMessages(result.violations, 'name')).toEqual(['Tên chiến dịch là bắt buộc.'])
    }
  })

  it('rejects a sale price not below the regular price and an end before the start', () => {
    const form = { ...valid(), endsAt: '2026-11-11T09:00', items: [{ ...valid().items[0], sale_price: '1000' }] }
    const result = buildRequest(form, () => 1000)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.violations.map((v) => v.field)).toEqual(['ends_at', 'items[0].sale_price'])
    }
  })

  it('interprets schedule times in the store timezone', () => {
    const result = buildRequest(valid(), () => 1000, 'Asia/Ho_Chi_Minh')
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.request.starts_at).toBe('2026-11-11T03:00:00.000Z')
  })
})

describe('isClaimedField', () => {
  it('claims known form fields and rows, leaving the rest for the summary', () => {
    expect(isClaimedField('items[0].sale_price', 1)).toBe(true)
    expect(isClaimedField('items[3].sale_price', 1)).toBe(false)
    expect(isClaimedField('body', 1)).toBe(false)
  })
})
