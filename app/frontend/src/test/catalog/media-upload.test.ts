import { describe, expect, it } from 'bun:test'

import { describeUploadError, MAX_IMAGE_UPLOAD_BYTES, validateLocalImageFile } from '@/features/catalog/media.service'

describe('R08: media image upload client validation and error copy', () => {
  it('accepts valid JPEG/PNG/WebP within 5 MiB and rejects SVG or oversized files', () => {
    expect(validateLocalImageFile({ size: 1024, type: 'image/png' })).toBeNull()
    expect(validateLocalImageFile({ size: 2048, type: 'image/jpeg' })).toBeNull()
    expect(validateLocalImageFile({ size: 4096, type: 'image/webp' })).toBeNull()

    expect(validateLocalImageFile({ size: 0, type: 'image/png' })).toContain('trống')
    expect(validateLocalImageFile({ size: MAX_IMAGE_UPLOAD_BYTES + 1, type: 'image/png' })).toContain('5 MiB')
    expect(validateLocalImageFile({ size: 1024, type: 'image/svg+xml' })).toContain('JPEG, PNG hoặc WebP')
  })

  it('returns clear fallback error message for non-axios errors', () => {
    expect(describeUploadError(new Error('boom'))).toContain('Không thể tải ảnh lên')
  })
})
