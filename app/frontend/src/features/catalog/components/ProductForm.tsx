import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'

import { useSetProductActive } from '../catalog.hook'
import type { CatalogCategory, CatalogProduct } from '../catalog.type'
import { summaryItems } from '../product-form.errors'
import { draftFromProduct, validateDraft, type FormErrors, type ProductDraft, type SkuRow } from '../product-form.logic'
import { useProductSave } from '../use-product-save'
import { ProductImagePanel } from './ProductImagePanel'
import { ProductInfoPanel } from './ProductInfoPanel'
import { ProductSkuTable } from './ProductSkuTable'

type Props = { product?: CatalogProduct; categories: CatalogCategory[] }

const withoutKeys = (errors: FormErrors, drop: (id: string) => boolean) => Object.fromEntries(Object.entries(errors).filter(([id]) => !drop(id)))

/** Create or edit a product (v2 ProductForm): info and image panels, the SKU table and a sticky save bar. */
export function ProductForm({ product, categories }: Props) {
  const location = useLocation()
  const navigate = useNavigate()
  const arrivalNotice = (location.state as { notice?: string } | null)?.notice
  const [draft, setDraft] = useState<ProductDraft>(() => draftFromProduct(product))
  // What the draft was built from; refetches of `product` (focus, other tabs) must not change what counts as edited.
  const [baseline, setBaseline] = useState(product)
  const [errors, setErrors] = useState<FormErrors>({})
  const [general, setGeneral] = useState<string | null>(null)
  const [failedSkus, setFailedSkus] = useState(0)
  const [notice, setNotice] = useState<string | null>(arrivalNotice ?? null)
  const [attempt, setAttempt] = useState(0)
  const summaryRef = useRef<HTMLDivElement>(null)
  const { save, saving } = useProductSave()
  const setActive = useSetProductActive()
  const issues = summaryItems(errors, draft.rows)

  useEffect(() => {
    if (attempt > 0) summaryRef.current?.focus()
  }, [attempt])

  // Shown once: drop it from the history entry so a reload or back/forward does not repeat it.
  useEffect(() => {
    if (arrivalNotice) navigate(location.pathname, { replace: true, state: null })
  }, [arrivalNotice, location.pathname, navigate])

  const patch = (change: Partial<ProductDraft>, field: string) => {
    setDraft((current) => ({ ...current, ...change }))
    setErrors((current) => withoutKeys(current, (id) => id === field))
  }
  const changeRows = (rows: SkuRow[], changedKey?: string) => {
    setDraft((current) => ({ ...current, rows }))
    if (changedKey) setErrors((current) => withoutKeys(current, (id) => id.startsWith(`pf-${changedKey}-`)))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice(null)
    const found = validateDraft(draft)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      setGeneral(null)
      setAttempt((n) => n + 1)
      return
    }
    const outcome = await save(draft, baseline)
    if (outcome.draft) setDraft(outcome.draft)
    if (outcome.product) setBaseline(outcome.product)
    setErrors(outcome.errors)
    setGeneral(outcome.general)
    setFailedSkus(outcome.failedSkus ?? 0)
    setNotice(outcome.notice ?? null)
    if (outcome.general || Object.keys(outcome.errors).length > 0) setAttempt((n) => n + 1)
  }

  return (
    <>
      <nav className="breadcrumb adm-crumbs" aria-label="Đường dẫn">
        <Link to="/admin/products">Sản phẩm</Link><Icon name="chevron" /><span aria-current="page">{product ? product.name : 'Thêm sản phẩm'}</span>
      </nav>
      <div className="admin-head adm-head">
        <div>
          <h1>{product ? <>Sửa sản phẩm <span className={`badge ${product.active ? 'badge-success' : 'badge-neutral'}`}>{product.active ? 'Đang bán' : 'Ngừng bán'}</span></> : 'Thêm sản phẩm'}</h1>
          <p>{product ? `${product.name} · ${product.skus.length} SKU` : 'Trường có dấu * là bắt buộc.'}</p>
        </div>
        {product && (
          <div className="actions">
            <button type="button" className={`btn${product.active ? ' adm-btn-danger' : ''}`} disabled={setActive.isPending} onClick={() => setActive.mutate({ productId: product.id, active: !product.active })}>
              {product.active ? 'Ngừng bán sản phẩm' : 'Mở bán lại sản phẩm'}
            </button>
          </div>
        )}
      </div>

      {(issues.length > 0 || general) && (
        <div ref={summaryRef} className="adm-notice adm-notice-danger" role="alert" tabIndex={-1}>
          <Icon name="alert" />
          <div>
            <b>{failedSkus > 0 ? 'Chưa lưu hết thay đổi' : 'Chưa lưu được sản phẩm'}</b>
            <p>{failedSkus > 0 ? `Thông tin sản phẩm đã lưu; còn ${failedSkus} SKU chưa lưu được. ${general ?? ''}` : general ?? `Có ${issues.length} lỗi cần sửa.`}</p>
            {issues.length > 0 && <ul className="adm-errlist">{issues.map((issue) => <li key={issue.id}><a href={`#${issue.id}`}>{issue.text}</a></li>)}</ul>}
          </div>
        </div>
      )}
      {notice && <p className="notice notice-success" role="status"><Icon name="info" />{notice}</p>}
      {setActive.isError && <p className="notice notice-danger" role="alert"><Icon name="info" />Không đổi được trạng thái sản phẩm. Vui lòng thử lại.</p>}

      <form noValidate onSubmit={(event) => void submit(event)}>
        {/* Locked while saving: the result replaces the draft, so edits typed meanwhile would be lost. */}
        <fieldset className="adm-form" disabled={saving}>
          <div className="adm-pf-top">
            <ProductInfoPanel draft={draft} categories={categories} errors={errors} onChange={patch} />
            <ProductImagePanel imageUrl={draft.imageUrl} error={errors['pf-img']} onChange={(imageUrl) => patch({ imageUrl }, 'pf-img')} />
          </div>
          <ProductSkuTable rows={draft.rows} creating={!product} errors={errors} onChange={changeRows} />
          <div className="adm-formbar">
            <span className="muted">Trường có dấu * là bắt buộc.</span>
            <div className="actions">
              <Link className="btn" to="/admin/products">Hủy</Link>
              <button className="btn btn-primary" type="submit">{saving ? 'Đang lưu…' : product ? 'Lưu thay đổi' : 'Lưu sản phẩm'}</button>
            </div>
          </div>
        </fieldset>
      </form>
    </>
  )
}
