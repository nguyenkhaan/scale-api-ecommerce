import { useParams } from 'react-router-dom'

import { FeedbackState } from '@/components/common'
import { useAdminProductQuery, useCategoriesQuery } from '@/features/catalog/catalog.hook'
import { isCatalogApiError } from '@/features/catalog/catalog.service'

import { ProductForm } from '../components/ProductForm'

/** `/admin/products/new` creates, `/admin/products/:id` edits. Keyed by the id so a new product opens a fresh form. */
export function AdminProductPage() {
  const { productId = '' } = useParams()
  return <ProductFormLoader key={productId} productId={productId} />
}

function ProductFormLoader({ productId }: { productId: string }) {
  const isNew = productId === 'new'
  const productQuery = useAdminProductQuery(isNew ? '' : productId)
  const categoriesQuery = useCategoriesQuery()

  // A failed background refetch keeps the cached data; only a first load without data replaces the form.
  if ((!isNew && productQuery.isPending) || categoriesQuery.isPending) return <FeedbackState kind="loading" title="Đang tải sản phẩm" message="Vui lòng chờ trong giây lát." />
  if (!isNew && !productQuery.data) {
    const notFound = isCatalogApiError(productQuery.error) && productQuery.error.status === 404
    return <FeedbackState kind={notFound ? 'notFound' : 'error'} title="Không thể tải sản phẩm" message="Sản phẩm không tồn tại hoặc phiên quản trị đã hết hạn." action={{ label: 'Tải lại', onClick: () => void productQuery.refetch() }} />
  }
  if (!categoriesQuery.data) {
    return <FeedbackState kind="error" title="Không thể tải danh mục" message="Không thể mở biểu mẫu vì thiếu danh sách danh mục." action={{ label: 'Tải lại', onClick: () => void categoriesQuery.refetch() }} />
  }
  return <ProductForm product={isNew ? undefined : productQuery.data} categories={categoriesQuery.data?.items ?? []} />
}
