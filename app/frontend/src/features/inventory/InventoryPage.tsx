import { useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { Dialog, FormField, LoadMoreButton } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { useStoreFormat } from '@/context/store-timezone'
import { adjustInventory, isCatalogApiError, listInventories, listInventoryAdjustments } from '@/features/catalog/catalog.service'
import type { Inventory, InventoryAdjustmentRequest } from '@/features/catalog/catalog.type'
import { validateAdjustment } from './inventory.logic'

const tabs = [{ id: 'all', label: 'Tất cả' }, { id: 'held', label: 'Đang giữ hàng' }, { id: 'empty', label: 'Hết hàng' }] as const
type Tab = typeof tabs[number]['id']

export function InventoryPage() {
  const client = useQueryClient()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [selection, setSelection] = useState<{ inventory: Inventory; mode: 'adjust' | 'history' } | null>(null)
  const [notice, setNotice] = useState('')
  const inventories = useInfiniteQuery({
    queryKey: ['catalog', 'inventory-pages'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listInventories({ limit: 20, cursor: pageParam }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    retry: false,
  })
  // shortcut: filters and totals cover loaded pages, use server filters/aggregates when inventory grows.
  const rows = inventories.data?.pages.flatMap((page) => page.items) ?? []
  const inTab = (row: Inventory, value: Tab) => value === 'all' || (value === 'held' ? row.reserved > 0 : row.available === 0)
  const shown = rows.filter((row) => inTab(row, tab) && (row.sku_code ?? row.sku_id).toLowerCase().includes(query.trim().toLowerCase()))
  const total = (field: 'on_hand' | 'reserved' | 'available') => rows.reduce((sum, row) => sum + row[field], 0)
  const selected = selection && (rows.find((row) => row.sku_id === selection.inventory.sku_id) ?? selection.inventory)
  const mutation = useMutation({
    mutationFn: ({ skuID, body }: { skuID: string; body: InventoryAdjustmentRequest }) => adjustInventory(skuID, body),
    retry: false,
    onSuccess: (updated) => {
      setNotice(`Đã điều chỉnh tồn kho. Hiện có: ${updated.on_hand}; đang giữ: ${updated.reserved}; khả dụng: ${updated.available}.`)
      setSelection(null)
      void client.invalidateQueries({ queryKey: ['catalog'] })
      void client.invalidateQueries({ queryKey: ['inventory-adjustments', updated.sku_id] })
    },
    onError: () => { void inventories.refetch() },
  })
  const open = (inventory: Inventory, mode: 'adjust' | 'history') => {
    mutation.reset()
    setSelection({ inventory, mode })
  }

  return <>
    <div className="admin-head"><div><h1>Tồn kho</h1><p>Mọi điều chỉnh đều cần lý do và được ghi vào lịch sử của SKU.</p></div><Link className="btn" to="/admin/products">Về danh sách sản phẩm</Link></div>
    <p className="inventory-formula"><Icon name="info" /><span><b>Khả dụng = Hiện có − Đang giữ</b> (hàng giữ cho đơn chờ thanh toán).</span></p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {inventories.data && <section className="kpis" aria-label="Tổng quan các SKU đã tải">
      <div className="kpi"><span>Hiện có</span><b>{total('on_hand')}</b><small>trên {rows.length} SKU đã tải</small></div>
      <div className="kpi"><span>Đang giữ</span><b>{total('reserved')}</b><small>cho đơn chờ thanh toán</small></div>
      <div className="kpi"><span>Khả dụng</span><b>{total('available')}</b><small>trong các SKU đã tải</small></div>
      <div className="kpi"><span>Hết hàng</span><b>{rows.filter((row) => row.available === 0).length}</b><small>SKU không còn khả dụng</small></div>
    </section>}
    <section className="panel" aria-label="Tồn kho theo SKU">
      <div className="tabs" role="group" aria-label="Lọc trạng thái tồn kho">{tabs.map((item) => <button key={item.id} className="tab" type="button" aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>{item.label}<span className="count">{rows.filter((row) => inTab(row, item.id)).length}</span></button>)}</div>
      <div className="filters"><label className="sr-only" htmlFor="inventory-search">Tìm SKU</label><input className="input" id="inventory-search" type="search" placeholder="Tìm mã SKU trong dữ liệu đã tải" value={query} onChange={(event) => setQuery(event.target.value)} /><span className="result" role="status">Hiển thị {shown.length} / {rows.length} SKU đã tải</span><button className="btn" type="button" disabled={inventories.isFetching} onClick={() => void inventories.refetch()}>Làm mới</button></div>
      {inventories.isPending && <p className="p1-pad" role="status">Đang tải tồn kho…</p>}
      {inventories.isError && <InventoryError error={inventories.error} onRetry={() => void inventories.refetch()} />}
      {!inventories.isPending && !inventories.isError && shown.length === 0 && <p className="p1-pad" role="status">Không có SKU phù hợp. Thử đổi bộ lọc hoặc tải thêm dữ liệu.</p>}
      {shown.length > 0 && <div className="table-wrap"><table className="data-table adm-cards inventory-table"><thead><tr><th scope="col">Mã SKU</th><th scope="col" className="r">Hiện có</th><th scope="col" className="r">Đang giữ</th><th scope="col" className="r">Khả dụng</th><th scope="col">Thao tác</th></tr></thead><tbody>{shown.map((row) => <tr key={row.sku_id}>
        <td data-label="Mã SKU"><code>{row.sku_code ?? row.sku_id}</code></td>
        <td data-label="Hiện có" className="r">{row.on_hand}</td><td data-label="Đang giữ" className="r"><span className={row.reserved ? 'inventory-held' : ''}>{row.reserved}</span></td>
        <td data-label="Khả dụng" className="r"><div className="inventory-available"><b>{row.available}</b><div className="stock-bar" aria-hidden="true"><i className="avail" style={{ width: `${row.on_hand ? row.available / row.on_hand * 100 : 0}%` }} /><i className="held" style={{ width: `${row.on_hand ? row.reserved / row.on_hand * 100 : 0}%` }} /></div></div></td>
        <td className="inventory-actions"><button className="btn btn-sm" onClick={() => open(row, 'adjust')}>Điều chỉnh<span className="sr-only"> {row.sku_code ?? row.sku_id}</span></button><button className="btn btn-sm" onClick={() => open(row, 'history')}>Lịch sử<span className="sr-only"> {row.sku_code ?? row.sku_id}</span></button></td>
      </tr>)}</tbody></table></div>}
      {inventories.hasNextPage && <div className="admin-more"><LoadMoreButton loading={inventories.isFetching} onClick={() => void inventories.fetchNextPage()} /></div>}
    </section>
    {selection && selected && <Dialog open variant="drawer" title={`${selection.mode === 'adjust' ? 'Điều chỉnh tồn' : 'Lịch sử điều chỉnh'} · ${selected.sku_code ?? selected.sku_id}`} onClose={() => { if (!mutation.isPending) setSelection(null) }}>
      {selection.mode === 'adjust' ? <AdjustmentForm key={selected.sku_id} inventory={selected} pending={mutation.isPending} error={mutation.error} onSave={(body) => mutation.mutate({ skuID: selected.sku_id, body })} onCancel={() => setSelection(null)} onHistory={() => open(selected, 'history')} onRefresh={() => void inventories.refetch()} /> : <InventoryHistory skuID={selected.sku_id} />}
    </Dialog>}
  </>
}

export function AdjustmentForm({ inventory, pending, error, onSave, onCancel, onHistory, onRefresh }: {
  inventory: Inventory; pending: boolean; error: unknown; onSave: (body: InventoryAdjustmentRequest) => void; onCancel: () => void; onHistory: () => void; onRefresh: () => void
}) {
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const errors = validateAdjustment(inventory, delta, reason)
  const apiError = isCatalogApiError(error) ? error : null
  const uncertain = error != null && (!apiError || apiError.status === 0 || apiError.status >= 500)
  const amount = Number(delta)
  const hasPreview = delta.trim() !== '' && Number.isSafeInteger(amount) && Number.isSafeInteger(inventory.on_hand + amount)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(errors).length || pending || uncertain) {
      event.currentTarget.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    onSave({ delta: amount, reason: reason.trim() })
  }

  return <form className="inventory-form" onSubmit={submit}>
    <dl className="inventory-trio"><div><dt>Hiện có</dt><dd>{inventory.on_hand}</dd></div><div><dt>Đang giữ</dt><dd className="inventory-held">{inventory.reserved}</dd></div><div><dt>Khả dụng</dt><dd>{inventory.available}</dd></div></dl>
    {error != null && <div className="notice notice-danger" role="alert">{uncertain ? <div>Chưa xác định điều chỉnh đã được lưu hay chưa. Kiểm tra lịch sử trước khi tạo điều chỉnh mới. <button type="button" className="btn btn-sm" onClick={onHistory}>Xem lịch sử</button></div> : <div>{apiError?.code === 'INVENTORY_BELOW_RESERVED' ? 'Tồn kho vừa thay đổi. Không thể giảm xuống dưới lượng đang giữ. Xem số liệu mới và sửa số lượng.' : apiError?.status === 401 || apiError?.status === 403 ? 'Phiên đăng nhập hoặc quyền quản trị không hợp lệ. Đăng nhập lại trước khi điều chỉnh.' : apiError?.status === 422 ? 'Số lượng hoặc lý do không hợp lệ. Kiểm tra lại thông tin điều chỉnh.' : 'Không thể điều chỉnh SKU này. Kiểm tra tồn kho và thử lại.'} <button type="button" className="btn btn-sm" onClick={onRefresh}>Tải lại số liệu</button>{(apiError?.status === 401 || apiError?.status === 403) && <Link className="btn btn-sm" to="/login?next=/admin/inventory">Đăng nhập lại</Link>}</div>}</div>}
    <FormField id="inventory-delta" label="Số lượng thay đổi" helper="Nhập số dương để cộng, số âm để trừ. Phải khác 0." errorMessages={(submitted || delta !== '') && errors.delta ? [errors.delta] : []}>{(props) => <input {...props} id="inventory-delta" className="input" type="number" step="1" required value={delta} disabled={pending || uncertain} onChange={(event) => setDelta(event.target.value)} />}</FormField>
    <FormField id="inventory-reason" label="Lý do" helper="Bắt buộc, tối đa 500 ký tự. Lý do được ghi vào lịch sử của SKU." errorMessages={submitted && errors.reason ? [errors.reason] : []}>{(props) => <textarea {...props} id="inventory-reason" className="input p1-textarea" required maxLength={500} value={reason} disabled={pending || uncertain} onChange={(event) => setReason(event.target.value)} />}</FormField>
    {hasPreview && <div className={`inventory-after ${errors.delta ? 'inventory-invalid' : ''}`} role="status"><b>Sau điều chỉnh (dự kiến)</b><div><span>Hiện có</span><b>{inventory.on_hand} → {inventory.on_hand + amount}</b></div><div><span>Khả dụng</span><b>{inventory.available} → {inventory.available + amount}</b></div></div>}
    <p className="p1-hint">Tồn kho có thể thay đổi khi có đơn mới. Chỉ số lượng tăng/giảm được áp dụng; hàng đang giữ luôn được bảo vệ.</p>
    <div className="inventory-form-actions"><button className="btn" type="button" disabled={pending} onClick={onCancel}>Hủy</button><button className="btn btn-primary" type="submit" disabled={pending || uncertain || !!errors.delta}>{pending ? 'Đang lưu…' : 'Xác nhận điều chỉnh'}</button></div>
  </form>
}

function InventoryHistory({ skuID }: { skuID: string }) {
  const { formatDateTime } = useStoreFormat()
  const history = useInfiniteQuery({ queryKey: ['inventory-adjustments', skuID], initialPageParam: undefined as string | undefined, queryFn: ({ pageParam }) => listInventoryAdjustments(skuID, pageParam), getNextPageParam: (page) => page.next_cursor ?? undefined, retry: false })
  const rows = history.data?.pages.flatMap((page) => page.items) ?? []
  return <>
    <p className="p1-hint">Mới nhất trước. Người thực hiện hiển thị bằng mã tài khoản đã được lưu.</p>
    {history.isPending && <p role="status">Đang tải lịch sử…</p>}
    {history.isError && <InventoryError error={history.error} onRetry={() => void history.refetch()} />}
    {!history.isPending && !history.isError && rows.length === 0 && <p role="status">Chưa có điều chỉnh cho SKU này.</p>}
    {rows.length > 0 && <div className="table-wrap"><table className="data-table adm-cards inventory-ledger"><thead><tr><th scope="col">Thời điểm</th><th scope="col">Người thực hiện</th><th scope="col" className="r">Trước</th><th scope="col" className="r">Sau</th><th scope="col" className="r">Thay đổi</th><th scope="col">Lý do</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td data-label="Thời điểm"><time dateTime={row.created_at}>{formatDateTime(row.created_at)}</time></td><td data-label="Người thực hiện"><code>{row.actor_user_id}</code></td><td data-label="Trước" className="r">{row.on_hand_before}</td><td data-label="Sau" className="r">{row.on_hand_after}</td><td data-label="Thay đổi" className="r"><b className={row.delta > 0 ? 'inventory-plus' : 'inventory-minus'}>{row.delta > 0 ? '+' : ''}{row.delta}</b></td><td data-label="Lý do">{row.reason}</td></tr>)}</tbody></table></div>}
    {history.hasNextPage && <div className="admin-more"><LoadMoreButton loading={history.isFetching} onClick={() => void history.fetchNextPage()} /></div>}
  </>
}

function InventoryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const status = isCatalogApiError(error) ? error.status : 0
  return <div className="p1-pad" role="alert"><p>{status === 401 || status === 403 ? 'Bạn cần đăng nhập bằng tài khoản quản trị để xem dữ liệu tồn kho.' : 'Không thể tải dữ liệu tồn kho.'}</p>{status === 401 || status === 403 ? <Link className="btn" to="/login?next=/admin/inventory">Đăng nhập lại</Link> : <button className="btn" onClick={onRetry}>Thử lại</button>}</div>
}
