import { useStoreFormat } from '@/context/store-timezone'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { formatVND } from '@/lib/format'
import { adminP1 } from './admin-p1.service'
import { parseZonedInput } from '@/lib/zoned-input'
import { adminErrorMessage } from './admin-error'
import { FocusHeading } from './FocusHeading'

const statuses: Record<string, string> = { pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', payment_failed: 'Thanh toán thất bại', cancelled: 'Đã hủy', expired: 'Hết hạn' }
type Filters = { order_number: string; status: string; from: string; to: string }
const initial: Filters = { order_number: '', status: '', from: '', to: '' }

export function OrdersPage() {
  const { formatDateTime, timeZone } = useStoreFormat()
  const [draft, setDraft] = useState(initial)
  const [filters, setFilters] = useState(initial)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [timeError, setTimeError] = useState('')
  const query = useQuery({ queryKey: ['admin-orders', filters, offset], queryFn: () => {
    const params = new URLSearchParams({ limit: '20', offset: String(offset) })
    if (filters.order_number.trim()) params.set('order_number', filters.order_number.trim())
    if (filters.status) params.set('status', filters.status)
    if (filters.from) params.set('from', filters.from)
    if (filters.to) params.set('to', filters.to)
    return adminP1.orders(params)
  } })
  const detail = useQuery({ queryKey: ['admin-order', selected], queryFn: () => adminP1.order(selected!), enabled: selected !== null })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const from = draft.from ? parseZonedInput(draft.from, timeZone) : ''
    const to = draft.to ? parseZonedInput(draft.to, timeZone) : ''
    if (from === null || to === null || (from && to && from >= to)) { setTimeError('Hãy chọn khoảng thời gian hợp lệ; thời điểm chuyển giờ có thể không xác định hoặc không tồn tại.'); return }
    setTimeError(''); setFilters({ ...draft, from, to }); setOffset(0); setSelected(null)
  }
  return <><div className="admin-head"><div><h1>Đơn hàng</h1><p>Tra cứu đơn theo múi giờ {timeZone ?? `thiết bị (${Intl.DateTimeFormat().resolvedOptions().timeZone})`}.</p></div></div>
    <section className="panel"><form className="p1-filters" onSubmit={submit}>
      <label>Mã đơn<input className="input" value={draft.order_number} onChange={(e) => setDraft({ ...draft, order_number: e.target.value })} /></label>
      <label>Trạng thái<select className="select" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}><option value="">Tất cả</option>{Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      <label>Từ thời điểm<input className="input" type="datetime-local" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
      <label>Trước thời điểm<input className="input" type="datetime-local" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
      <button className="btn btn-primary">Tìm đơn</button>
    </form>
    {timeError && <p role="alert" className="p1-pad p1-error">{timeError}</p>}
    {query.isLoading ? <p className="p1-pad">Đang tải đơn hàng…</p> : query.isError ? <p role="alert" className="p1-pad">{adminErrorMessage(query.error, 'Không thể tải đơn hàng.')} <button className="btn" onClick={() => void query.refetch()}>Thử lại</button></p> : !query.data?.items.length ? <p className="p1-pad">Không tìm thấy đơn hàng.</p> : <div className="table-wrap"><table className="data-table adm-cards"><thead><tr><th>Mã đơn</th><th>Ngày tạo</th><th>Trạng thái</th><th>Tổng tiền</th><th>Thao tác</th></tr></thead><tbody>{query.data.items.map((order) => <tr key={order.id}><td><b>{order.order_number}</b></td><td data-label="Ngày tạo">{formatDateTime(order.created_at)}</td><td data-label="Trạng thái">{statuses[order.status] ?? order.status}</td><td data-label="Tổng tiền">{formatVND(order.total_amount)}</td><td data-label="Thao tác"><button className="btn btn-sm" aria-label={`Xem chi tiết đơn ${order.order_number}`} onClick={() => setSelected(order.id)}>Xem chi tiết</button></td></tr>)}</tbody></table></div>}
    <div className="p1-pagination"><button className="btn" disabled={offset === 0 || query.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>Trang trước</button><span>Trang {offset / 20 + 1}</span><button className="btn" disabled={!query.data?.has_more || query.isFetching} onClick={() => setOffset(offset + 20)}>Trang sau</button></div></section>
    {selected && <section className="panel"><div className="panel-head"><FocusHeading key={selected}>Chi tiết đơn hàng</FocusHeading><button className="btn btn-sm" onClick={() => setSelected(null)}>Đóng</button></div>
      {detail.isLoading ? <p className="p1-pad">Đang tải chi tiết…</p> : detail.isError ? <p role="alert" className="p1-pad">{adminErrorMessage(detail.error, 'Không thể tải chi tiết.')} <button className="btn" onClick={() => void detail.refetch()}>Thử lại</button></p> : detail.data && <div className="p1-pad p1-detail"><div><b>{detail.data.order.order_number}</b><p>{statuses[detail.data.order.status] ?? detail.data.order.status} · {formatVND(detail.data.order.total_amount)}</p><p>Người nhận: {detail.data.order.recipient.name} · {detail.data.order.recipient.phone}</p><p>Địa chỉ: {detail.data.order.recipient.address}</p><p>Đặt lúc {formatDateTime(detail.data.order.created_at)}{detail.data.terminal_at && ` · Kết thúc ${formatDateTime(detail.data.terminal_at)}`}</p><p>Thanh toán: {detail.data.order.payment_status ?? 'Chưa tạo phiên'}</p></div>
        <div><h3>Hàng đã đặt</h3><ul>{detail.data.order.items.map((item) => <li key={item.id}>{item.product_name} ({item.sku_code}) · {item.quantity} × {formatVND(item.unit_price)} = {formatVND(item.subtotal)}</li>)}</ul></div>
        <div><h3>Sự kiện thanh toán</h3>{detail.data.payment_events?.length ? <ul>{detail.data.payment_events.map((event, index) => <li key={`${event.event_id}-${index}`}>{formatDateTime(event.received_at)} · {event.event_type} · {event.result}</li>)}</ul> : <p>Chưa có sự kiện thanh toán.</p>}<p className="p1-hint">Hiển thị tối đa 100 sự kiện gần nhất.</p></div></div>}
    </section>}
  </>
}
