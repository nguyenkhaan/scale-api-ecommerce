import { Icon } from '@/components/common/Icon'

import { newSkuRow, type FormErrors, type SkuRow } from '../product-form.logic'
import { ProductSkuRow } from './ProductSkuRow'

type Props = {
  rows: SkuRow[]
  creating: boolean
  errors: FormErrors
  onChange: (rows: SkuRow[], changedKey?: string) => void
}

/** SKU lines of the product. New lines carry their initial stock; saved ones show their selling state instead. */
export function ProductSkuTable({ rows, creating, errors, onChange }: Props) {
  const hasNew = rows.some((row) => !row.id)
  const lastHeading = creating ? 'Tồn ban đầu' : hasNew ? 'Trạng thái / Tồn ban đầu' : 'Trạng thái'
  return (
    <section className="panel" aria-labelledby="pf-skus">
      <div className="panel-head adm-ph"><h2 className="panel-title" id="pf-skus">SKU <span className="adm-count">{rows.length}</span></h2></div>
      <ul className="adm-rules">
        {creating
          ? <><li>Mã SKU không được trùng.</li><li>Tồn ban đầu chỉ nhập khi tạo mới.</li></>
          : <><li>Mã SKU và thuộc tính không đổi sau khi tạo.</li><li>SKU thêm mới cần nhập tồn ban đầu.</li></>}
      </ul>
      <div className="table-wrap">
        <table className="data-table adm-cards adm-pftable">
          <thead>
            <tr>
              <th scope="col">Mã SKU <span className="adm-req" aria-hidden="true">*</span></th>
              <th scope="col">Thuộc tính</th>
              <th scope="col">Giá thường (₫) <span className="adm-req" aria-hidden="true">*</span></th>
              <th scope="col">Tối đa mỗi đơn</th>
              <th scope="col">{lastHeading}</th>
              {hasNew && <th scope="col"><span className="sr-only">Thao tác</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <ProductSkuRow
                key={row.key}
                row={row}
                index={index}
                errors={errors}
                showAction={hasNew}
                canRemove={!creating || rows.length > 1}
                onChange={(next) => onChange(rows.map((candidate) => (candidate.key === row.key ? next : candidate)), row.key)}
                onRemove={() => onChange(rows.filter((candidate) => candidate.key !== row.key), row.key)}
              />
            ))}
          </tbody>
        </table>
      </div>
      <div className="adm-addrow">
        <button className="btn btn-sm btn-outline-brand" type="button" onClick={() => onChange([...rows, newSkuRow()])}><Icon name="plus" />Thêm SKU</button>
      </div>
    </section>
  )
}
