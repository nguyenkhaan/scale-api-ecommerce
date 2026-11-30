import type { CatalogSku } from '../catalog.type'
import { variantDimensions } from '../variant.logic'

/** "Thông tin chi tiết": only facts the catalog really stores (no invented brand or material). */
export function ProductSpecs({ categoryName, skus, selected }: { categoryName: string | null; skus: CatalogSku[]; selected: CatalogSku }) {
  const rows = variantDimensions(skus)
  const variants = rows
    ? `${rows.map((row) => `${row.values.length} ${row.label.toLowerCase()}`).join(' · ')} (${skus.length} SKU)`
    : `${skus.length} phân loại`
  return (
    <section className="panel panel-pad" aria-labelledby="specs-title">
      <h2 id="specs-title" className="pd-section-title">Thông tin chi tiết</h2>
      <table className="spec">
        <tbody>
          <tr><th scope="row">Danh mục</th><td>{categoryName ?? 'Chưa phân loại'}</td></tr>
          <tr><th scope="row">Mã SKU</th><td className="num">{selected.code}</td></tr>
          {Object.entries(selected.attributes ?? {}).map(([key, value]) => (
            <tr key={key}><th scope="row">{key.charAt(0).toLocaleUpperCase('vi') + key.slice(1)}</th><td>{String(value)}</td></tr>
          ))}
          <tr><th scope="row">Phân loại</th><td>{variants}</td></tr>
        </tbody>
      </table>
    </section>
  )
}
