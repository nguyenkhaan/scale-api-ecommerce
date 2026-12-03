import { isApiError } from '@/lib/api-error'
import type { FlashSaleStatus } from '@/features/flashsale/flashsale.type'
import { describeCartFailure } from '@/features/cart/cart.logic'
import { violationMessage } from '@/lib/violation-messages'

export type AdminAction = 'edit' | 'schedule' | 'cancel_schedule' | 'stop'

/** draft: edit + schedule; scheduled (upcoming): cancel schedule; active: stop; ended/stopped: view only. */
export function adminActionsFor(status: FlashSaleStatus): AdminAction[] {
  switch (status) {
    case 'draft':
      return ['edit', 'schedule']
    case 'scheduled':
      return ['cancel_schedule']
    case 'active':
      return ['stop']
    default:
      return []
  }
}

export const adminActionLabels: Record<AdminAction, string> = {
  edit: 'Chỉnh sửa',
  schedule: 'Lên lịch',
  cancel_schedule: 'Hủy lịch',
  stop: 'Dừng chiến dịch',
}

export const STATE_CONFLICT_MESSAGE =
  'Trạng thái chiến dịch đã thay đổi. Danh sách đã được tải lại; hãy kiểm tra rồi thử lại.'

export const SCHEDULE_OVERLAP_MESSAGE =
  'Có SKU đang nằm trong chiến dịch khác (đã lên lịch hoặc đã dừng) trùng khung giờ. Hãy đổi khung giờ hoặc bỏ SKU trùng.'

export type AdminFailure = { text: string; stateConflict: boolean; requiresLogin: boolean }

export function describeAdminFailure(err: unknown): AdminFailure {
  if (isApiError(err)) {
    if (err.code === 'STATE_TRANSITION_CONFLICT') return { text: STATE_CONFLICT_MESSAGE, stateConflict: true, requiresLogin: false }
    if (err.code === 'SALE_SCHEDULE_OVERLAP') return { text: SCHEDULE_OVERLAP_MESSAGE, stateConflict: false, requiresLogin: false }
    if (err.code === 'SALE_WINDOW_ENDED') return { text: 'Không thể lên lịch vì thời gian kết thúc đã qua. Hãy chỉnh sửa thời gian chiến dịch rồi thử lại.', stateConflict: false, requiresLogin: false }
    if (err.code === 'SALE_NOT_DRAFT') return { text: 'Chỉ có thể chỉnh sửa hoặc lên lịch chiến dịch ở trạng thái bản nháp. Hãy kiểm tra lại trạng thái chiến dịch.', stateConflict: true, requiresLogin: false }
    if (err.code === 'SALE_ITEM_IN_USE') return { text: 'Không thể xóa SKU vì SKU này đang được giỏ hàng, lịch sử mua hoặc dữ liệu sử dụng tham chiếu. Hãy giữ lại SKU và thử lại.', stateConflict: false, requiresLogin: false }
    if (err.code === 'SALE_QUOTA_BELOW_COMMITTED') return { text: 'Tổng số suất không thể nhỏ hơn số suất đang giữ hoặc đã bán. Hãy tăng số suất rồi thử lại.', stateConflict: false, requiresLogin: false }
    if (err.code === 'SALE_CANNOT_CANCEL_SCHEDULE') return { text: 'Không thể hủy lịch: chỉ chiến dịch đã lên lịch và chưa bắt đầu mới có thể hủy lịch.', stateConflict: true, requiresLogin: false }
    if (err.code === 'SALE_CANNOT_STOP') return { text: 'Không thể dừng: chỉ chiến dịch đang diễn ra mới có thể dừng nhận đơn.', stateConflict: true, requiresLogin: false }
    if (err.status === 401) return { text: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', stateConflict: false, requiresLogin: true }
    if (err.status === 403) return { text: 'Bạn không có quyền quản trị hoặc phiên làm việc không hợp lệ. Hãy tải lại trang và thử lại.', stateConflict: false, requiresLogin: false }
    if (err.code === 'RESOURCE_NOT_FOUND') {
      return { text: 'Chiến dịch không còn tồn tại; danh sách đã được tải lại.', stateConflict: true, requiresLogin: false }
    }
    if (err.code === 'VALIDATION_ERROR' && err.violations.length > 0) {
      return { text: err.violations.map(violationMessage).join(' '), stateConflict: false, requiresLogin: false }
    }
  }
  return { text: describeCartFailure(err).text, stateConflict: false, requiresLogin: false }
}
