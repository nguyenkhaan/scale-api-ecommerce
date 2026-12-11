import type { Inventory } from '@/features/catalog/catalog.type'

export function validateAdjustment(inventory: Inventory, delta: string, reason: string) {
  const amount = Number(delta)
  const errors: { delta?: string; reason?: string } = {}
  if (!Number.isSafeInteger(amount) || amount === 0) {
    errors.delta = 'Nhập số nguyên khác 0 trong phạm vi hỗ trợ.'
  } else if (!Number.isSafeInteger(inventory.on_hand) || !Number.isSafeInteger(inventory.on_hand + amount)) {
    errors.delta = 'Số tồn sau điều chỉnh vượt phạm vi hỗ trợ.'
  } else if (inventory.on_hand + amount < inventory.reserved) {
    errors.delta = `Không thể giảm xuống dưới lượng đang giữ (${inventory.reserved}). Bạn chỉ có thể trừ tối đa ${inventory.available}.`
  }
  if (!reason.trim()) errors.reason = 'Nhập lý do điều chỉnh.'
  else if ([...reason.trim()].length > 500) errors.reason = 'Lý do tối đa 500 ký tự.'
  return errors
}
