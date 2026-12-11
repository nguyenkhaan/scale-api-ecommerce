import { describe, expect, it } from 'bun:test'
import { adminErrorMessage } from '@/features/admin-p1/admin-error'
import { ApiError } from '@/lib/api-error'

const fallback = 'Không thể lưu.'

describe('admin P1 error messages', () => {
  it('tells the admin to sign in again when the session expired', () => {
    expect(adminErrorMessage(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }), fallback)).toContain('đăng nhập lại')
  })

  it('separates a missing admin role or CSRF rejection from a validation failure', () => {
    expect(adminErrorMessage(new ApiError({ status: 403, code: 'FORBIDDEN' }), fallback)).toContain('quyền quản trị')
  })

  it('names the duplicated category code', () => {
    expect(adminErrorMessage(new ApiError({ status: 409, code: 'CATEGORY_SLUG_EXISTS' }), fallback)).toContain('Mã danh mục đã tồn tại')
  })

  it('lists each rejected field with its form label', () => {
    const error = new ApiError({ status: 422, code: 'VALIDATION_FAILED', violations: [{ field: 'timezone', reason: 'must be a valid IANA time zone' }] })
    expect(adminErrorMessage(error, fallback)).toContain('Múi giờ')
  })

  it('reports a network failure and keeps the fallback for anything unknown', () => {
    expect(adminErrorMessage(new ApiError({ status: 0, code: 'NETWORK_ERROR' }), fallback)).toContain('máy chủ')
    expect(adminErrorMessage(new ApiError({ status: 500, code: 'INTERNAL' }), fallback)).toBe(fallback)
    expect(adminErrorMessage(new Error('boom'), fallback)).toBe(fallback)
  })
})
