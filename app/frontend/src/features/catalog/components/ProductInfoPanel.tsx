import type { CatalogCategory } from '../catalog.type'
import type { FormErrors, ProductDraft } from '../product-form.logic'
import { controlProps } from '../admin-field'
import { FieldError } from './AdminField'

type Props = {
  draft: ProductDraft
  categories: CatalogCategory[]
  errors: FormErrors
  onChange: (patch: Partial<ProductDraft>, field: string) => void
}

/** Name, category and description of the product. */
export function ProductInfoPanel({ draft, categories, errors, onChange }: Props) {
  return (
    <section className="panel" aria-labelledby="pf-info">
      <div className="panel-head adm-ph"><h2 className="panel-title" id="pf-info">Thông tin sản phẩm</h2></div>
      <div className="adm-grid adm-grid-2">
        <div className="adm-field span-2">
          <label htmlFor="pf-name">Tên sản phẩm <span className="adm-req" aria-hidden="true">*</span></label>
          <input {...controlProps('pf-name', errors['pf-name'], 'input')} type="text" required maxLength={200} placeholder="Ví dụ: Áo thun basic" value={draft.name} onChange={(event) => onChange({ name: event.target.value }, 'pf-name')} />
          <FieldError id="pf-name" text={errors['pf-name']} />
        </div>
        <div className="adm-field">
          <label htmlFor="pf-cat">Danh mục</label>
          <select {...controlProps('pf-cat', errors['pf-cat'], 'select')} value={draft.categoryId} onChange={(event) => onChange({ categoryId: event.target.value }, 'pf-cat')}>
            <option value="">Chưa phân loại</option>
            {draft.categoryId && !categories.some((category) => category.id === draft.categoryId) && <option value={draft.categoryId}>Danh mục đang ẩn</option>}
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <FieldError id="pf-cat" text={errors['pf-cat']} />
        </div>
        <div className="adm-field span-2">
          <label htmlFor="pf-desc">Mô tả</label>
          <textarea {...controlProps('pf-desc', errors['pf-desc'], 'input adm-textarea')} rows={4} maxLength={5000} value={draft.description} onChange={(event) => onChange({ description: event.target.value }, 'pf-desc')} />
          <FieldError id="pf-desc" text={errors['pf-desc']} />
        </div>
      </div>
    </section>
  )
}
