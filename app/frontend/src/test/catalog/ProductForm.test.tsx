import { describe, expect, it } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { ProductForm } from '@/features/catalog/components/ProductForm'
import type { CatalogProduct } from '@/features/catalog/catalog.type'

const product: CatalogProduct = {
  id: 'p1',
  name: 'Áo thun basic',
  description: 'Cotton',
  category_id: 'c1',
  image_url: '/img/products/tshirt-black.svg',
  active: true,
  skus: [
    { id: 's1', code: 'AT-DEN-M', attributes: { màu: 'Đen' }, regular_price: 199000, active: true, max_quantity_per_order: 5 },
    { id: 's2', code: 'AT-TRANG-L', attributes: {}, regular_price: 199000, active: false, max_quantity_per_order: 3 },
  ],
}

function render(subject?: CatalogProduct) {
  const client = new QueryClient()
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter><ProductForm product={subject} categories={[{ id: 'c1', name: 'Thời trang', slug: 'thoi-trang' }]} /></MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ProductForm', () => {
  it('creates with editable SKU lines, initial stock and no dead inventory link', () => {
    const markup = render()
    expect(markup).toContain('<h1>Thêm sản phẩm</h1>')
    expect(markup).toContain('aria-label="Mã SKU, dòng 1"')
    expect(markup).toContain('aria-label="Tồn ban đầu, dòng 1"')
    expect(markup).toContain('Chưa có ảnh')
    expect(markup).toContain('Lưu sản phẩm')
    expect(markup).not.toContain('Tồn kho</a>')
    expect(markup).not.toContain('Thương hiệu')
  })

  it('edits with fixed codes, per-SKU selling state and the product stop action', () => {
    const markup = render(product)
    expect(markup).toContain('Sửa sản phẩm')
    expect(markup).toContain('Ngừng bán sản phẩm')
    expect(markup).toContain('Không đổi')
    expect(markup).toContain('aria-label="Ngừng bán SKU AT-DEN-M"')
    expect(markup).toContain('aria-label="Mở bán lại SKU AT-TRANG-L"')
    expect(markup).toContain('<b>Màu</b> Đen')
    expect(markup).toContain('value="5"')
    expect(markup).toContain('Ảnh chính')
    expect(markup).toContain('Lưu thay đổi')
    expect(markup).not.toContain('aria-label="Mã SKU, dòng 1"')
  })

  it('keeps a hidden category selectable instead of showing it as uncategorised', () => {
    const markup = render({ ...product, category_id: 'hidden-1' })
    expect(markup).toContain('<option value="hidden-1" selected="">Danh mục đang ẩn</option>')
  })
})
