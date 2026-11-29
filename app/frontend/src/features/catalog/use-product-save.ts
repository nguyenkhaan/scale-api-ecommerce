import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { catalogQueryKeys } from './catalog.hook'
import { createProduct, createSKU, updateProduct, updateSKU } from './catalog.service'
import type { CatalogProduct, CatalogSku } from './catalog.type'
import { describeSaveFailure } from './product-form.errors'
import { afterEditSave, createRequest, productUpdate, skuInput, skuUpdate, type FormErrors, type ProductDraft, type SkuRow } from './product-form.logic'

export type SaveOutcome = {
  errors: FormErrors
  general: string | null
  /** Set after an edit reached the server: the form continues from it. */
  draft?: ProductDraft
  product?: CatalogProduct
  /** SKU writes that failed while the product itself was saved. */
  failedSkus?: number
  notice?: string
}

/**
 * Saves the form. Create is one request (one transaction). Edit writes the product, then each changed or new SKU in
 * parallel (separate rows). The result is rebuilt from the write responses, not a refetch, so it never depends on a
 * second request succeeding; rows whose write failed keep what the admin typed.
 *
 * `baseline` is the product the draft was built from: SKUs are diffed against it, not against data refetched since,
 * so a row the admin did not touch is never sent back with a stale value.
 */
export function useProductSave() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)

  async function create(draft: ProductDraft): Promise<SaveOutcome> {
    try {
      const created = await createProduct(createRequest(draft))
      queryClient.setQueryData(catalogQueryKeys.adminProduct(created.id), created)
      void queryClient.invalidateQueries({ queryKey: ['catalog', 'admin-products'] })
      navigate(`/admin/products/${created.id}`, { replace: true, state: { notice: 'Đã tạo sản phẩm và tồn ban đầu cho các SKU.' } })
      return { errors: {}, general: null }
    } catch (error) {
      return describeSaveFailure(error, (index) => (index === null ? (draft.rows.length === 1 ? draft.rows[0] : undefined) : draft.rows[index]))
    }
  }

  async function edit(baseline: CatalogProduct, draft: ProductDraft): Promise<SaveOutcome> {
    let updated: CatalogProduct
    try {
      updated = await updateProduct(baseline.id, productUpdate(draft))
    } catch (error) {
      return describeSaveFailure(error, () => undefined)
    }
    const jobs = draft.rows.flatMap((row) => {
      if (!row.id) return [{ row, run: () => createSKU(baseline.id, skuInput(row)) }]
      const saved = baseline.skus.find((sku) => sku.id === row.id)
      const body = saved ? skuUpdate(row, saved) : null
      return body ? [{ row, run: () => updateSKU(row.id as string, body) }] : []
    })
    const results = await Promise.allSettled(jobs.map((job) => job.run()))
    const written = new Map<string, CatalogSku>()
    const failed = new Map<string, SkuRow>()
    const errors: FormErrors = {}
    let general: string | null = null
    results.forEach((result, index) => {
      const { row } = jobs[index]
      if (result.status === 'fulfilled') {
        written.set(row.key, result.value)
        return
      }
      failed.set(row.key, row)
      const failure = describeSaveFailure(result.reason, () => row)
      Object.assign(errors, failure.errors)
      general ??= failure.general
    })

    const { product, draft: next } = afterEditSave(updated, draft, written, failed)
    queryClient.setQueryData(catalogQueryKeys.adminProduct(baseline.id), product)
    void queryClient.invalidateQueries({ queryKey: ['catalog', 'admin-products'] })
    return { errors, general, draft: next, product, failedSkus: failed.size, notice: failed.size === 0 ? 'Đã lưu thay đổi.' : undefined }
  }

  async function save(draft: ProductDraft, baseline?: CatalogProduct): Promise<SaveOutcome> {
    setSaving(true)
    try {
      return baseline ? await edit(baseline, draft) : await create(draft)
    } finally {
      setSaving(false)
    }
  }

  return { save, saving }
}
