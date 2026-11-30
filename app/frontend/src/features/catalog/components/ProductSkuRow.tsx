import { Icon } from '@/components/common/Icon'

import { fieldId, type AttrDraft, type FormErrors, type RowField, type SkuRow } from '../product-form.logic'
import { controlProps } from '../admin-field'
import { FieldError } from './AdminField'

type Props = {
  row: SkuRow
  index: number
  errors: FormErrors
  showAction: boolean
  canRemove: boolean
  onChange: (row: SkuRow) => void
  onRemove: () => void
}

const fields: RowField[] = ['code', 'attrs', 'price', 'max', 'stock']

/** One SKU line. A saved SKU keeps its code and attributes; price, per-order cap and selling state stay editable. */
export function ProductSkuRow({ row, index, errors, showAction, canRemove, onChange, onRemove }: Props) {
  const n = index + 1
  const id = (field: RowField) => fieldId(row.key, field)
  const error = (field: RowField) => errors[id(field)]
  const set = (patch: Partial<SkuRow>) => onChange({ ...row, ...patch })
  const setAttr = (at: number, patch: Partial<AttrDraft>) => set({ attributes: row.attributes.map((pair, i) => (i === at ? { ...pair, ...patch } : pair)) })
  const toggleLabel = row.active ? 'Ngừng bán' : 'Mở bán lại'

  return (
    <tr className={fields.some(error) ? 'adm-row-err' : undefined}>
      <td data-label="Mã SKU">
        {row.id ? (
          <><code className="adm-sku">{row.code}</code><small className="adm-locknote"><Icon name="lock" />Không đổi</small></>
        ) : (
          <>
            <input {...controlProps(id('code'), error('code'), 'input adm-in-code')} type="text" required maxLength={100} aria-label={`Mã SKU, dòng ${n}`} value={row.code} onChange={(event) => set({ code: event.target.value })} />
            <FieldError id={id('code')} text={error('code')} />
          </>
        )}
      </td>
      <td data-label="Thuộc tính">
        {row.id ? (
          <div className="adm-attrs">
            {row.attributes.length === 0 && <span className="muted">Không có</span>}
            {row.attributes.map((pair) => <span key={pair.key} className="adm-attr-ro"><b>{pair.key.charAt(0).toLocaleUpperCase('vi') + pair.key.slice(1)}</b> {pair.value}</span>)}
          </div>
        ) : (
          <div className="adm-attrs">
            {row.attributes.map((pair, at) => (
              <div className="adm-attr" key={at}>
                <input {...(at === 0 ? controlProps(id('attrs'), error('attrs'), 'input') : { className: 'input' })} type="text" placeholder="Màu" aria-label={`Tên thuộc tính ${at + 1}, dòng ${n}`} value={pair.key} onChange={(event) => setAttr(at, { key: event.target.value })} />
                <input className="input" type="text" placeholder="Đen" aria-label={`Giá trị thuộc tính ${at + 1}, dòng ${n}`} value={pair.value} onChange={(event) => setAttr(at, { value: event.target.value })} />
              </div>
            ))}
            <button className="adm-linkbtn" type="button" onClick={() => set({ attributes: [...row.attributes, { key: '', value: '' }] })}><Icon name="plus" />Thêm thuộc tính</button>
            <FieldError id={id('attrs')} text={error('attrs')} />
          </div>
        )}
      </td>
      <td data-label="Giá thường (₫)">
        <div className="adm-money">
          <input {...controlProps(id('price'), error('price'), 'input num')} type="number" required min={1} step={1} inputMode="numeric" aria-label={`Giá thường, dòng ${n}`} value={row.regularPrice} onChange={(event) => set({ regularPrice: event.target.value })} />
          <span aria-hidden="true">₫</span>
        </div>
        <FieldError id={id('price')} text={error('price')} />
      </td>
      <td data-label="Tối đa mỗi đơn">
        <input {...controlProps(id('max'), error('max'), 'input num adm-in-sm')} type="number" required min={1} step={1} inputMode="numeric" aria-label={`Tối đa mỗi đơn, dòng ${n}`} value={row.maxQuantity} onChange={(event) => set({ maxQuantity: event.target.value })} />
        <FieldError id={id('max')} text={error('max')} />
      </td>
      {row.id ? (
        <td data-label="Trạng thái">
          <div className="adm-skustatus">
            <span className={`status ${row.active ? 'on' : 'off'}`}>{row.active ? 'Đang bán' : 'Ngừng bán'}</span>
            <button className={`adm-linkbtn${row.active ? ' danger' : ''}`} type="button" aria-label={`${toggleLabel} SKU ${row.code}`} onClick={() => set({ active: !row.active })}>{toggleLabel}</button>
          </div>
        </td>
      ) : (
        <td data-label="Tồn ban đầu">
          <input {...controlProps(id('stock'), error('stock'), 'input num adm-in-sm')} type="number" required min={0} step={1} inputMode="numeric" aria-label={`Tồn ban đầu, dòng ${n}`} value={row.initialOnHand} onChange={(event) => set({ initialOnHand: event.target.value })} />
          <FieldError id={id('stock')} text={error('stock')} />
        </td>
      )}
      {showAction && (
        <td className="adm-cell-act adm-cell-abs">
          {!row.id && <button className="adm-iconbtn" type="button" aria-label={`Bỏ dòng SKU ${n}`} disabled={!canRemove} onClick={onRemove}><Icon name="trash" /></button>}
        </td>
      )}
    </tr>
  )
}
