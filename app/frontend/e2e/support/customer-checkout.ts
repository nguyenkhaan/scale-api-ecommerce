import { expect, type APIRequestContext, type Page } from '@playwright/test'

/** The headphones of the development fixture (cmd/seed/data.json); they sit in the seeded live flash sale. */
export const SEED_PRODUCT_ID = '13000000-0000-4000-8000-000000000001'
export const SEED_PRODUCT_NAME = 'Tai nghe Bluetooth X2 chống ồn, pin 30 giờ'

/** Registers an isolated customer through the API, then signs in through the login form. */
export async function signInNewCustomer(page: Page, request: APIRequestContext, label: string): Promise<void> {
  const email = `${label}-${Date.now()}@example.test`
  const password = 'browser-test-password-42'
  const registration = await request.post('/api/auth/register', { data: { email, password } })
  expect(registration.status(), 'create an isolated browser test customer').toBe(201)
  await signIn(page, email, password)
}

export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(page.getByRole('link', { name: 'Đăng nhập' })).toHaveCount(0)
}

/** Adds the seeded product to the cart, previews it and places the order; returns the new order ID. */
export async function placeSeedOrder(page: Page): Promise<string> {
  await page.goto(`/products/${SEED_PRODUCT_ID}`)
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await expect(page.getByText(`Đã thêm "${SEED_PRODUCT_NAME}"`, { exact: false })).toBeVisible()
  await page.goto('/cart')
  await expect(page.getByRole('list').getByText(SEED_PRODUCT_NAME)).toBeVisible()
  await page.getByRole('button', { name: /^Xem trước đơn/ }).click()
  await page.getByRole('textbox').nth(0).fill('Người nhận kiểm thử')
  await page.getByRole('textbox').nth(1).fill('0901234567')
  await page.getByRole('textbox').nth(2).fill('1 Đường Kiểm Thử, Quận 1')
  await page.getByRole('button', { name: 'Đặt hàng' }).click()
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/)
  return page.url().split('/').pop()!
}

/** Reads the order as the signed-in customer, through the same cookies as the page. */
export async function readOrder(page: Page, orderID: string): Promise<{ status: string; order_number: string }> {
  const response = await page.request.get(`/api/orders/${orderID}`)
  expect(response.ok(), 'read the order as its owner').toBeTruthy()
  return response.json()
}

/** Cancels the order if a test stopped before ending it, so it does not hold fixture stock until expiry. */
export async function cancelIfPending(page: Page, orderID: string | undefined): Promise<void> {
  if (!orderID) return
  await page.evaluate(async (id) => {
    const csrf = document.cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith('salescale_csrf='))?.split('=').slice(1).join('=') ?? ''
    await fetch(`/api/orders/${id}/cancel`, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': decodeURIComponent(csrf) } })
  }, orderID)
}
