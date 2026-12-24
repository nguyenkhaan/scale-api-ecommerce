import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { describeUploadError, uploadAdminImage, validateLocalImageFile } from '@/features/catalog/media.service'
import { isApiError } from '@/lib/api-error'
import { adminP1, type Store } from './admin-p1.service'
import { adminErrorMessage } from './admin-error'

const empty: Store = { name: '', description: '', logo_url: '', contact: '', timezone: 'Asia/Ho_Chi_Minh' }

export function StorePage() {
  const query = useQuery({ queryKey: ['store'], queryFn: adminP1.getStore, retry: false })
  const missing = isApiError(query.error) && query.error.status === 404
  return <><div className="admin-head"><div><h1>Thông tin cửa hàng</h1><p>Thông tin này được hiển thị cho khách hàng.</p></div></div>
    {query.isLoading ? <p>Đang tải thông tin cửa hàng…</p> : query.isError && !missing ? <p role="alert">Không thể tải thông tin cửa hàng. <button className="btn" onClick={() => void query.refetch()}>Thử lại</button></p> : <StoreForm initial={query.data ?? empty} />}
  </>
}

function StoreForm({ initial }: { initial: Store }) {
  const [form, setForm] = useState(initial)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [logoStatus, setLogoStatus] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const client = useQueryClient()
  const mutation = useMutation({ mutationFn: adminP1.saveStore, onSuccess: (store) => { client.setQueryData(['store'], store) } })
  const change = (key: keyof Store, value: string) => {
    if (mutation.isSuccess || mutation.isError) mutation.reset()
    setForm((current) => ({ ...current, [key]: value }))
  }
  const handleLogoFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const localError = validateLocalImageFile(file)
    if (localError) {
      setLogoError(localError)
      setLogoStatus(null)
      return
    }
    setLogoError(null)
    setLogoStatus('Đang tải logo lên kho lưu trữ…')
    setUploadingLogo(true)
    try {
      const uploaded = await uploadAdminImage(file)
      change('logo_url', uploaded.url)
      setLogoStatus('Đã tải logo lên thành công. Bấm Lưu thông tin để áp dụng.')
    } catch (err) {
      setLogoError(describeUploadError(err))
      setLogoStatus(null)
    } finally {
      setUploadingLogo(false)
    }
  }
  const submit = (event: FormEvent) => { event.preventDefault(); mutation.mutate(form) }
  return <form className="panel p1-form" onSubmit={submit}>
    <div className="panel-head"><div><h2 className="panel-title">Nhận diện cửa hàng</h2><p className="p1-hint">Một cấu hình dùng chung cho cửa hàng.</p></div></div>
    <div className="p1-fields">
      <label className="adm-field">Tên cửa hàng <input className="input" required maxLength={200} value={form.name} onChange={(e) => change('name', e.target.value)} /></label>
      <label className="adm-field">Mô tả ngắn <textarea className="input p1-textarea" maxLength={5000} value={form.description} onChange={(e) => change('description', e.target.value)} /></label>
      <div className="adm-field">
        <label htmlFor="store-logo-file">Tải logo từ thiết bị (JPEG, PNG, WebP · tối đa 5 MiB)</label>
        <input id="store-logo-file" className="input" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingLogo} onChange={(e) => void handleLogoFile(e)} />
        {logoStatus && <p className="p1-hint" role="status">{logoStatus}</p>}
        {logoError && <p className="p1-error" role="alert">{logoError}</p>}
      </div>
      <label className="adm-field">URL logo <input className="input" type="text" inputMode="url" maxLength={2048} value={form.logo_url} onChange={(e) => change('logo_url', e.target.value)} placeholder="https://example.com/logo.png hoặc /media/…" /></label>
      <label className="adm-field">Thông tin liên hệ <textarea className="input p1-textarea" maxLength={2000} value={form.contact} onChange={(e) => change('contact', e.target.value)} /></label>
      <label className="adm-field">Múi giờ <input className="input" required maxLength={100} value={form.timezone} onChange={(e) => change('timezone', e.target.value)} placeholder="Asia/Ho_Chi_Minh" /></label>
      {mutation.isError && <p role="alert" className="p1-error">{adminErrorMessage(mutation.error, 'Không thể lưu thông tin cửa hàng. Vui lòng thử lại.')}</p>}
      {mutation.isSuccess && <p role="status">Đã lưu thông tin cửa hàng.</p>}
      <div><button className="btn btn-primary" disabled={mutation.isPending || uploadingLogo}>{mutation.isPending ? 'Đang lưu…' : 'Lưu thông tin'}</button></div>
    </div>
  </form>
}
