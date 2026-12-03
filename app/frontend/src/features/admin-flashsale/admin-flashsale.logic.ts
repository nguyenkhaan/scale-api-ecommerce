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
  'Không thể thực hiện thao tác: trạng thái chiến dịch có thể đã thay đổi hoặc thời gian kết thúc đã qua. Danh sách đã được tải lại; hãy kiểm tra trạng thái và thời gian rồi thử lại.'

export const SCHEDULE_OVERLAP_MESSAGE =
  'Có SKU đang nằm trong chiến dịch khác (đã lên lịch hoặc đã dừng) trùng khung giờ. Hãy đổi khung giờ hoặc bỏ SKU trùng.'

export type AdminFailure = { text: string; stateConflict: boolean; requiresLogin: boolean }

export function describeAdminFailure(err: unknown): AdminFailure {
  if (isApiError(err)) {
    if (err.code === 'STATE_TRANSITION_CONFLICT') return { text: STATE_CONFLICT_MESSAGE, stateConflict: true, requiresLogin: false }
    if (err.code === 'SALE_SCHEDULE_OVERLAP') return { text: SCHEDULE_OVERLAP_MESSAGE, stateConflict: false, requiresLogin: false }
    if (err.status === 401 || err.status === 403) {
      return { text: 'Phiên đăng nhập đã hết hạn hoặc bạn không có quyền quản trị.', stateConflict: false, requiresLogin: true }
    }
    if (err.code === 'RESOURCE_NOT_FOUND') {
      return { text: 'Chiến dịch không còn tồn tại; danh sách đã được tải lại.', stateConflict: true, requiresLogin: false }
    }
    if (err.code === 'VALIDATION_ERROR' && err.violations.length > 0) {
      return { text: err.violations.map(violationMessage).join(' '), stateConflict: false, requiresLogin: false }
    }
  }
  return { text: describeCartFailure(err).text, stateConflict: false, requiresLogin: false }
}
