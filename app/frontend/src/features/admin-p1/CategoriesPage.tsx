import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminP1, type Category } from './admin-p1.service'
import { adminErrorMessage } from './admin-error'
import { FocusHeading } from './FocusHeading'

type CategoryForm = Omit<Category, 'id'>
const blank: CategoryForm = { name: '', slug: '', description: '', is_visible: true }

export function CategoriesPage() {
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['admin-categories', offset], queryFn: () => adminP1.categories(offset) })
  const mutation = useMutation({ mutationFn: ({ body, id }: { body: CategoryForm; id?: string }) => adminP1.saveCategory(body, id), onSuccess: () => { void client.invalidateQueries({ queryKey: ['admin-categories'] }); void client.invalidateQueries({ queryKey: ['catalog'] }); setEditing(null) } })
  return <><div className="admin-head"><div><h1>Danh mục</h1><p>Quản lý danh mục và trạng thái hiển thị trên cửa hàng.</p></div><button className="btn btn-primary" onClick={() => { mutation.reset(); setEditing('new') }}>+ Thêm danh mục</button></div>
    {editing && <CategoryEditor key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? blank : editing} pending={mutation.isPending} error={mutation.isError ? adminErrorMessage(mutation.error, 'Không thể lưu danh mục. Vui lòng thử lại.') : null} onCancel={() => setEditing(null)} onSave={(body) => mutation.mutate({ body, id: editing === 'new' ? undefined : editing.id })} />}
    <section className="panel"><div className="panel-head"><h2 className="panel-title">Danh sách danh mục</h2></div>
      {query.isLoading ? <p className="p1-pad">Đang tải danh mục…</p> : query.isError ? <p role="alert" className="p1-pad">{adminErrorMessage(query.error, 'Không thể tải danh mục.')} <button className="btn" onClick={() => void query.refetch()}>Thử lại</button></p> : !query.data?.items.length ? <p className="p1-pad">Chưa có danh mục ở trang này.</p> : <div className="table-wrap"><table className="data-table adm-cards"><thead><tr><th>Tên danh mục</th><th>Mã</th><th>Hiển thị</th><th>Thao tác</th></tr></thead><tbody>{query.data.items.map((category) => <tr key={category.id}><td><b>{category.name}</b><small className="p1-sub">{category.description}</small></td><td data-label="Mã">{category.slug}</td><td data-label="Trạng thái"><span className={`status ${category.is_visible ? 'on' : 'off'}`}>{category.is_visible ? 'Đang hiển thị' : 'Đã ẩn'}</span></td><td data-label="Thao tác"><button className="btn btn-sm" aria-label={`Chỉnh sửa danh mục ${category.name}`} onClick={() => { mutation.reset(); setEditing(category) }}>Chỉnh sửa</button></td></tr>)}</tbody></table></div>}
      <div className="p1-pagination"><button className="btn" disabled={offset === 0 || query.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>Trang trước</button><span>Trang {offset / 20 + 1}</span><button className="btn" disabled={!query.data?.has_more || query.isFetching} onClick={() => setOffset(offset + 20)}>Trang sau</button></div>
    </section></>
}

function CategoryEditor({ initial, pending, error, onSave, onCancel }: { initial: CategoryForm; pending: boolean; error: string | null; onSave: (body: CategoryForm) => void; onCancel: () => void }) {
  const [form, setForm] = useState<CategoryForm>({ name: initial.name, slug: initial.slug, description: initial.description, is_visible: initial.is_visible })
  const submit = (event: FormEvent) => { event.preventDefault(); onSave(form) }
  return <form className="panel p1-form" onSubmit={submit}><div className="panel-head"><FocusHeading>{initial.name ? `Sửa danh mục ${initial.name}` : 'Thêm danh mục'}</FocusHeading></div><div className="p1-fields">
    <label className="adm-field">Tên danh mục <input className="input" required maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
    <label className="adm-field">Mã danh mục <input className="input" required maxLength={100} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label>
    <label className="adm-field">Mô tả <textarea className="input p1-textarea" maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
    <label><input type="checkbox" checked={form.is_visible} onChange={(e) => setForm({ ...form, is_visible: e.target.checked })} /> Hiển thị trên cửa hàng</label>
    <p className="p1-hint">Ẩn danh mục sẽ ẩn các sản phẩm thuộc danh mục khỏi cửa hàng; lịch sử vẫn được giữ.</p>
    {error && <p role="alert" className="p1-error">{error}</p>}
    <div className="p1-actions"><button className="btn btn-primary" disabled={pending}>{pending ? 'Đang lưu…' : 'Lưu danh mục'}</button><button className="btn" type="button" onClick={onCancel} disabled={pending}>Hủy</button></div>
  </div></form>
}
