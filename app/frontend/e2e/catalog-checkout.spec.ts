import { expect, test } from '@playwright/test'

import { SEED_PRODUCT_ID, cancelIfPending, placeSeedOrder, signInNewCustomer } from './support/customer-checkout'

type Product = { id: string; name: string; category_id: string | null }

test('public catalog shows active products, filters categories and hides inactive products', async ({ page, request }) => {
  const response = await request.get('/api/products?limit=100')
  expect(response.ok(), 'seeded catalog must be available').toBeTruthy()
  const catalog = await response.json() as { items: Product[] }
  const activeProduct = catalog.items.find((product) => product.id === SEED_PRODUCT_ID)
  const categoryProduct = catalog.items.find((product) => product.id === '13000000-0000-4000-8000-000000000002')
  expect(activeProduct, 'development fixture must include the headphones').toBeDefined()
  expect(categoryProduct, 'development fixture must include the T-shirt in another category').toBeDefined()

  const categories = await (await request.get('/api/categories')).json() as { items: { id: string; name: string }[] }
  const shirtCategory = categories.items.find((category) => category.id === categoryProduct!.category_id)
  expect(shirtCategory, 'the shirt fixture must belong to a visible category').toBeDefined()

  await page.goto('/')
  await page.getByRole('searchbox', { name: 'Tìm sản phẩm' }).fill('tai nghe')
  await page.getByRole('search').getByRole('button', { name: 'Tìm kiếm' }).click()
  await expect(page).toHaveURL(/\/products\?query=tai(%20|\+)nghe$/)
  const results = page.getByRole('list', { name: 'Danh sách sản phẩm' })
  await expect(results.getByRole('link', { name: activeProduct!.name })).toBeVisible()
  await expect(results.getByRole('link', { name: categoryProduct!.name })).toHaveCount(0)
  await expect(page.getByText('Sản phẩm nội bộ (ẩn)')).toHaveCount(0)

  await page.goto('/products')
  await page.getByRole('button', { name: shirtCategory!.name, exact: true }).click()
  await expect(results.getByRole('link', { name: categoryProduct!.name })).toBeVisible()
  await expect(results.getByRole('link', { name: activeProduct!.name })).toHaveCount(0)

  await page.goto(`/products/${activeProduct!.id}`)
  await expect(page.getByRole('heading', { name: activeProduct!.name })).toBeVisible()
  await expect(page.getByRole('button', { name: /TN-X2-DEN/ })).toHaveAttribute('aria-pressed', 'true')

  await page.goto('/products/13000000-0000-4000-8000-000000000004')
  await expect(page.getByText('Không tìm thấy sản phẩm', { exact: true })).toBeVisible()
})

test('customer can place an order through the browser and cancel it to release the reservation', async ({ page, request }) => {
  let orderID: string | undefined
  try {
    await signInNewCustomer(page, request, 'browser-checkout')
    orderID = await placeSeedOrder(page)
    await expect(page.getByRole('heading', { level: 1, name: /^Đơn / })).toBeVisible()
    await expect(page.getByText('Hạn thanh toán:')).toBeVisible()

    await page.getByRole('button', { name: 'Hủy đơn' }).click()
    await page.getByRole('button', { name: 'Xác nhận hủy đơn' }).click()
    await expect(page.getByText('Đã hủy', { exact: true })).toBeVisible()
    orderID = undefined
  } finally {
    await cancelIfPending(page, orderID)
  }
})
