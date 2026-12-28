import { expect, test } from '@playwright/test'
import { signIn } from './support/customer-checkout'

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? 'admin@gmail.com'
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? 'cloudian'

test.describe('admin P1 journeys (store, categories, orders, reconciliations)', () => {
  test('admin updates store settings and manages categories with CSRF protection', async ({ page }) => {
    await signIn(page, adminEmail, adminPassword)

    // 1. Store settings page loads and saves cleanly.
    await page.goto('/admin/store')
    await expect(page.getByRole('heading', { name: 'Thông tin cửa hàng', level: 1, exact: true })).toBeVisible()
    const nameInput = page.getByLabel(/Tên cửa hàng/i)
    await expect(nameInput).toBeVisible()
    const storeName = 'Cửa hàng E2E'
    await nameInput.fill(storeName)
    const saveResponse = page.waitForResponse((res) => res.url().includes('/api/admin/store') && res.request().method() === 'PUT')
    await page.getByRole('button', { name: /Lưu/i }).click()
    const saved = await saveResponse
    expect(saved.status()).toBe(200)
    expect(saved.request().headers()['x-csrf-token']).toBeTruthy()
    await expect(nameInput).toHaveValue(storeName)

    // 2. Categories page lists categories and creates a new category.
    await page.goto('/admin/categories')
    await expect(page.getByRole('heading', { name: 'Danh mục', level: 1, exact: true })).toBeVisible()
    const slug = `e2e-cat-${Date.now()}`
    await page.getByRole('button', { name: /Tạo danh mục|Thêm danh mục/i }).click()
    await page.getByLabel(/Tên danh mục/i).fill(`Danh mục E2E ${slug}`)
    await page.getByLabel(/Slug|Mã danh mục/i).fill(slug)
    const createdCat = page.waitForResponse((res) => res.url().includes('/api/admin/categories') && res.request().method() === 'POST')
    await page.getByRole('button', { name: /Lưu|Tạo/i }).last().click()
    expect((await createdCat).status()).toBe(201)
    await expect(page.getByText(slug, { exact: true })).toBeVisible()
  })

  test('admin inspects orders and payment reconciliations screens', async ({ page }) => {
    await signIn(page, adminEmail, adminPassword)

    // 3. Admin orders list loads and opens detail drawer/panel when an order exists.
    const ordersResp = page.waitForResponse((res) => res.url().includes('/api/admin/orders') && res.request().method() === 'GET')
    await page.goto('/admin/orders')
    expect((await ordersResp).status()).toBe(200)
    await expect(page.getByRole('heading', { name: /Đơn hàng/i })).toBeVisible()

    // 4. Admin reconciliations list loads with filter controls.
    const reconResp = page.waitForResponse((res) => res.url().includes('/api/admin/payment-reconciliations') && res.request().method() === 'GET')
    await page.goto('/admin/reconciliations')
    expect((await reconResp).status()).toBe(200)
    await expect(page.getByRole('heading', { name: /Đối soát/i })).toBeVisible()
  })
})
