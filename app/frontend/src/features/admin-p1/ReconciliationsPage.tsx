import { useStoreFormat } from '@/context/store-timezone'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { formatVND } from '@/lib/format'
import { adminP1, type Reconciliation } from './admin-p1.service'
import { adminErrorMessage } from './admin-error'
import { FocusHeading } from './FocusHeading'

export function ReconciliationsPage() {
  const { formatDateTime } = useStoreFormat()
  const [status, setStatus] = useState('open')
  const [orderId, setOrderId] = useState('')
  const [filterId, setFilterId] = useState('')
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<Reconciliation | null>(null)
  const [note, setNote] = useState('')
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['admin-reconciliations', status, filterId, offset], queryFn: () => { const params = new URLSearchParams({ limit: '20', offset: String(offset) }); if (status) params.set('status', status); if (filterId) params.set('order_id', filterId); return adminP1.reconciliations(params) } })
  const review = useMutation({ mutationFn: ({ id, text }: { id: string; text: string }) => adminP1.review(id, text), onSuccess: () => { void client.invalidateQueries({ queryKey: ['admin-reconciliations'] }); setSelected(null); setNote('') } })
  const submit = (event: FormEvent) => { event.preventDefault(); if (selected && note.trim()) review.mutate({ id: selected.id, text: note.trim() }) }
  return <><div className="admin-head"><div><h1>Đối soát thanh toán</h1><p>Rà soát các sự kiện thanh toán bất thường.</p></div></div>
    <section className="panel"><form className="p1-filters" onSubmit={(event) => { event.preventDefault(); setFilterId(orderId.trim()); setOffset(0) }}>
      <label>Trạng thái<select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0) }}><option value="open">Chờ rà soát</option><option value="reviewed">Đã rà soát</option><option value="">Tất cả</option></select></label>
      <label>ID đơn hàng<input className="input" value={orderId} onChange={(e) => setOrderId(e.target.value)} /></label><button className="btn btn-primary">Lọc</button>
    </form>
    {query.isLoading ? <p className="p1-pad">Đang tải đối soát…</p> : query.isError ? <p role="alert" className="p1-pad">{adminErrorMessage(query.error, 'Không thể tải đối soát. Kiểm tra ID đơn và thử lại.')} <button className="btn" onClick={() => void query.refetch()}>Thử lại</button></p> : !query.data?.items.length ? <p className="p1-pad">Không có trường hợp phù hợp.</p> : <div className="table-wrap"><table className="data-table adm-cards"><thead><tr><th>Đơn hàng</th><th>Lý do</th><th>Thời gian</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{query.data.items.map((item) => <tr key={item.id}><td><b>{item.order_id}</b></td><td data-label="Lý do">{item.reason}</td><td data-label="Thời gian">{formatDateTime(item.created_at)}</td><td data-label="Trạng thái">{item.status === 'open' ? 'Chờ rà soát' : 'Đã rà soát'}</td><td data-label="Thao tác"><button className="btn btn-sm" aria-label={`Xem bằng chứng đơn ${item.order_id}`} onClick={() => { review.reset(); setSelected(item); setNote(item.review_note ?? '') }}>Xem bằng chứng</button></td></tr>)}</tbody></table></div>}
    <div className="p1-pagination"><button className="btn" disabled={offset === 0 || query.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>Trang trước</button><span>Trang {offset / 20 + 1}</span><button className="btn" disabled={!query.data?.has_more || query.isFetching} onClick={() => setOffset(offset + 20)}>Trang sau</button></div></section>
    {selected && <section className="panel"><div className="panel-head"><FocusHeading key={selected.id}>Bằng chứng thanh toán</FocusHeading><button className="btn btn-sm" onClick={() => setSelected(null)}>Đóng</button></div><div className="p1-pad p1-detail"><p>Đơn: {selected.order_id}</p><p>Phiên thanh toán: {selected.payment_session_id ?? 'Không có thông tin'}</p><p>Sự kiện: {selected.event_id} · {selected.event_type} · {selected.result}</p><p>Số tiền: {formatVND(selected.amount)} · Nguồn {selected.source_verified ? 'đã xác minh' : 'chưa xác minh'}</p><p>Tiếp nhận: {formatDateTime(selected.received_at)}</p><p>Lý do: {selected.reason}</p><form onSubmit={submit}><label className="adm-field">Ghi chú rà soát<textarea className="input p1-textarea" required maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label><p className="p1-hint">Việc rà soát không thay đổi đơn hàng hoặc tồn kho.</p>{review.isError && <p role="alert" className="p1-error">{adminErrorMessage(review.error, 'Không thể lưu ghi chú. Vui lòng thử lại.')}</p>}<button className="btn btn-primary" disabled={review.isPending || !note.trim()}>{review.isPending ? 'Đang lưu…' : 'Lưu và đánh dấu đã rà soát'}</button></form></div></section>}
  </>
}
