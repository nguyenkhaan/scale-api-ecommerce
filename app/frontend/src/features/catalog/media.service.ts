import axios from 'axios'

import { privateClient } from '@/api/client'
import { csrfCookieName, readDocumentCookie } from '@/lib/csrf'

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024
export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type UploadedMedia = {
  url: string
  object_key: string
  content_type: string
  size_bytes: number
  width: number
  height: number
}

export function validateLocalImageFile(file: Pick<File, 'size' | 'type'>): string | null {
  if (file.size <= 0) return 'Tệp ảnh trống, vui lòng chọn tệp khác.'
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) return 'Ảnh vượt quá giới hạn tối đa 5 MiB.'
  if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return 'Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WebP.'
  }
  return null
}

export function describeUploadError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0
    if (status === 401 || status === 403) return 'Phiên quản trị hoặc mã bảo vệ CSRF không hợp lệ. Vui lòng đăng nhập lại.'
    if (status === 413) return 'Ảnh vượt quá giới hạn tối đa 5 MiB.'
    if (status === 415) return 'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận JPEG, PNG hoặc WebP.'
    if (status === 422) return 'Tệp ảnh bị hỏng hoặc kích thước vượt quá 4096×4096 pixel.'
    if (status === 503) return 'Kho lưu trữ ảnh tạm thời không khả dụng. Vui lòng thử lại sau.'
    if (status === 0) return 'Không thể kết nối máy chủ khi tải ảnh lên. Vui lòng thử lại.'
  }
  return 'Không thể tải ảnh lên. Vui lòng thử lại.'
}

export async function uploadAdminImage(file: File): Promise<UploadedMedia> {
  const formData = new FormData()
  formData.append('file', file)
  const response = await privateClient.post<UploadedMedia>('/admin/media/images', formData, {
    headers: {
      'X-CSRF-Token': readDocumentCookie(csrfCookieName) ?? '',
    },
  })
  return response.data
}
