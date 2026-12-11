import { isApiError } from '@/lib/api-error'

/** Form labels for fields the admin P1 APIs can reject, so a 422 names what the admin typed. */
const fieldLabels: Record<string, string> = {
  name: 'Tên',
  slug: 'Mã danh mục',
  description: 'Mô tả',
  contact: 'Thông tin liên hệ',
  logo_url: 'URL logo',
  timezone: 'Múi giờ (dùng tên IANA, ví dụ Asia/Ho_Chi_Minh)',
  note: 'Ghi chú rà soát',
  order_id: 'ID đơn hàng',
  order_number: 'Mã đơn',
  from: 'Từ thời điểm',
  to: 'Trước thời điểm',
  body: 'Nội dung biểu mẫu (độ dài hoặc trường bắt buộc)',
}

/** Maps an admin API failure to a message by status and stable code, never by the server's English text. */
export function adminErrorMessage(error: unknown, fallback: string): string {
  if (!isApiError(error)) return fallback
  if (error.status === 0) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử lại.'
  if (error.status === 403) return 'Tài khoản không có quyền quản trị hoặc phiên đã thay đổi. Tải lại trang rồi thử lại.'
  if (error.code === 'CATEGORY_SLUG_EXISTS') return 'Mã danh mục đã tồn tại. Hãy chọn mã khác.'
  if (error.status === 404) return 'Không tìm thấy dữ liệu. Có thể dữ liệu đã thay đổi; tải lại trang rồi thử lại.'
  if (error.status === 422 && error.violations.length > 0) {
    const fields = [...new Set(error.violations.map((violation) => fieldLabels[violation.field] ?? violation.field))]
    return `Dữ liệu chưa hợp lệ: ${fields.join(', ')}.`
  }
  if (error.status === 429) return 'Có quá nhiều yêu cầu. Chờ một lát rồi thử lại.'
  return fallback
}
