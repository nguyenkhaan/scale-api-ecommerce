import { Icon } from '@/components/common/Icon'

import type { CatalogSku } from '../catalog.type'
import { skuLabel } from '../catalog.view'
import { isValueAvailable, pickVariant, variantDimensions } from '../variant.logic'

type Props = { skus: CatalogSku[]; selected: CatalogSku; onSelect: (skuId: string) => void }

/** "Màu" / "Kích cỡ" rows when SKUs share their attributes; otherwise one button per SKU. */
export function VariantPicker({ skus, selected, onSelect }: Props) {
  const rows = variantDimensions(skus)
  if (!rows) {
    return (
      <div className="opt-group">
        <span className="opt-label">Phân loại: <b>{skuLabel(selected)}</b></span>
        <div className="opts">
          {skus.map((sku) => (
            <button key={sku.id} type="button" className="opt" aria-pressed={sku.id === selected.id} onClick={() => onSelect(sku.id)}>
              <span>{skuLabel(sku)}<small className="num">{sku.code}</small></span>
              {sku.current_offer && <span className="badge badge-sale-soft"><Icon name="bolt" className="size-3" />Sale</span>}
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <>
      {rows.map((row, index) => {
        const current = String(selected.attributes?.[row.key] ?? '')
        return (
          <div key={row.key} className="opt-group" role="group" aria-label={row.label}>
            <span className="opt-label">{row.label}: <b>{current}</b></span>
            <div className="opts">
              {row.values.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="opt"
                  aria-pressed={value === current}
                  disabled={!isValueAvailable(skus, rows, selected, index, value)}
                  onClick={() => onSelect(pickVariant(skus, rows, selected, index, value).id)}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}
