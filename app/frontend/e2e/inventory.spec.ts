import { expect, test, type Page } from '@playwright/test'
import { signIn } from './support/customer-checkout'

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? 'admin@gmail.com'
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? 'cloudian'

async function createInventory(page: Page, skuCount = 1) {
  await signIn(page, adminEmail, adminPassword)
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'salescale_csrf')!.value
  const skuCode = `000-INV-${Date.now()}`
  const skuCodes = Array.from({ length: skuCount }, (_, index) => skuCount === 1 ? skuCode : `${skuCode}-${String(index).padStart(2, '0')}`)
  const response = await page.request.post('/api/admin/products', {
    headers: { 'X-CSRF-Token': token },
    data: { name: `Hàng kiểm thử tồn kho ${skuCode}`, skus: skuCodes.map((code) => ({ code, regular_price: 10000, max_quantity_per_order: 10, initial_on_hand: 10 })) },
  })
  expect(response.status()).toBe(201)
  const product = await response.json() as { id: string; skus: { id: string }[] }
  return { skuCode: skuCodes[0], skuCodes, skuID: product.skus[0].id, token }
}

test('admin adjusts stock, sees the committed ledger, and keeps drawers usable by keyboard on mobile', async ({ page }, testInfo) => {
  const fixture = await createInventory(page)
  await page.goto('/admin/inventory')
  await page.getByRole('searchbox', { name: 'Tìm SKU' }).fill(fixture.skuCode)
  const row = page.getByRole('row').filter({ has: page.getByText(fixture.skuCode, { exact: true }) })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: /^Điều chỉnh/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.getByLabel('Số lượng thay đổi', { exact: true }).fill('-11')
  await expect(dialog.getByText(/Không thể giảm xuống dưới lượng đang giữ/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Xác nhận điều chỉnh' })).toBeDisabled()
  await page.getByLabel('Số lượng thay đổi', { exact: true }).fill('5')
  await page.getByLabel('Lý do', { exact: true }).fill('Nhập thêm hàng kiểm thử')
  await expect(dialog.getByText('10 → 15', { exact: true })).toHaveCount(2)
  const saved = page.waitForResponse((response) => response.url().endsWith(`/inventories/${fixture.skuID}/adjustments`) && response.request().method() === 'POST')
  await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh' }).click()
  const result = await saved
  expect(result.status()).toBe(200)
  expect(result.request().headers()['x-csrf-token']).toBeTruthy()
  await expect(page.getByText(/Đã điều chỉnh tồn kho. Hiện có: 15/)).toBeVisible()
  await expect(row.getByRole('cell', { name: 'Hiện có 15', exact: true })).toBeVisible()
  await expect(row.getByRole('cell', { name: 'Khả dụng 15', exact: true })).toBeVisible()
  await row.getByRole('button', { name: /^Lịch sử/ }).click()
  await expect(dialog.getByText('Nhập thêm hàng kiểm thử', { exact: true })).toBeVisible()
  await expect(dialog.getByText('+5', { exact: true })).toBeVisible()
  const close = dialog.getByRole('button', { name: 'Đóng', exact: true })
  expect((await dialog.boundingBox())?.y).toBe(0)
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(close).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.screenshot({ path: testInfo.outputPath('inventory-history-mobile.png') })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(row.getByRole('button', { name: /^Lịch sử/ })).toBeFocused()
  await page.setViewportSize({ width: 1280, height: 900 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.screenshot({ path: testInfo.outputPath('inventory-desktop.png'), fullPage: true })
})

test('a lost adjustment response blocks resubmission and the ledger shows the single committed change', async ({ page }) => {
  const fixture = await createInventory(page)
  let posts = 0
  await page.route(`**/admin/inventories/${fixture.skuID}/adjustments`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    posts++
    const result = await route.fetch()
    expect(result.status()).toBe(200)
    await route.abort('failed')
  })
  await page.goto('/admin/inventory')
  await page.getByRole('searchbox', { name: 'Tìm SKU' }).fill(fixture.skuCode)
  await page.getByRole('button', { name: `Điều chỉnh ${fixture.skuCode}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await page.getByLabel('Số lượng thay đổi', { exact: true }).fill('2')
  await page.getByLabel('Lý do', { exact: true }).fill('Phản hồi bị mất sau khi lưu')
  await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh' }).click()
  await expect(dialog.getByText(/Chưa xác định điều chỉnh đã được lưu/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Xác nhận điều chỉnh' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Xem lịch sử', exact: true }).click()
  await expect(dialog.getByText('Phản hồi bị mất sau khi lưu', { exact: true })).toHaveCount(1)
  await expect(dialog.getByText('+2', { exact: true })).toBeVisible()
  expect(posts).toBe(1)
})

test('inventory and adjustment history load subsequent cursor pages', async ({ page }) => {
  const fixture = await createInventory(page, 21)
  for (let index = 0; index < 21; index++) {
    const response = await page.request.post(`/api/admin/inventories/${fixture.skuID}/adjustments`, { headers: { 'X-CSRF-Token': fixture.token }, data: { delta: 1, reason: `Lô lịch sử ${index}` } })
    expect(response.status()).toBe(200)
  }
  const initialPage = page.waitForResponse((response) =>
    response.request().method() === 'GET' && response.url().includes('/api/admin/inventories') && !response.url().includes('cursor='),
  )
  await page.goto('/admin/inventory')
  expect((await initialPage).status()).toBe(200)
  await expect(page.getByRole('button', { name: 'Làm mới', exact: true })).toBeEnabled()
  const last = page.getByRole('button', { name: `Điều chỉnh ${fixture.skuCodes.at(-1)}`, exact: true })
  await expect(last).toHaveCount(0)
  const loadMore = page.getByRole('button', { name: 'Tải thêm', exact: true })
  for (let step = 0; step < 25 && (await last.count()) === 0; step++) {
    await expect(loadMore).toBeVisible()
    await expect(loadMore).toBeEnabled()
    const nextPage = page.waitForResponse((response) =>
      response.request().method() === 'GET' && response.url().includes('/api/admin/inventories') && response.url().includes('cursor='),
    )
    await loadMore.click()
    expect((await nextPage).status()).toBe(200)
    await expect(page.getByRole('button', { name: 'Làm mới', exact: true })).toBeEnabled()
  }
  await expect(last).toBeVisible()
  await page.getByRole('button', { name: `Lịch sử ${fixture.skuCode}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Lô lịch sử 20', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Lô lịch sử 0', { exact: true })).toHaveCount(0)
  const nextHistoryPage = page.waitForResponse((response) =>
    response.request().method() === 'GET' && response.url().includes(`/api/admin/inventories/${fixture.skuID}/adjustments`) && response.url().includes('cursor='),
  )
  await dialog.getByRole('button', { name: 'Tải thêm', exact: true }).click()
  expect((await nextHistoryPage).status()).toBe(200)
  await expect(dialog.getByText('Lô lịch sử 0', { exact: true })).toBeVisible()
})
