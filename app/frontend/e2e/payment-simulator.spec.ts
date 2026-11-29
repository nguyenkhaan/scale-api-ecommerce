import { expect, test, type Browser, type Page } from '@playwright/test'

import { cancelIfPending, placeSeedOrder, readOrder, signIn, signInNewCustomer } from './support/customer-checkout'

// Development fixture admin (cmd/seed/data.json); the simulator is only served on dev/test environments.
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@gmail.com'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'cloudian'

type Outcome = { option: 'succeeded' | 'failed'; title: string; status: string }

const outcomes: Outcome[] = [
  { option: 'succeeded', title: 'Thanh toán thành công', status: 'confirmed' },
  { option: 'failed', title: 'Thanh toán thất bại', status: 'payment_failed' },
]

/** Signs the fixture admin in on its own browser context and sends one simulator event for the order. */
async function sendSimulatorEvent(browser: Browser, baseURL: string, orderNumber: string, option: Outcome['option']) {
  const context = await browser.newContext({ baseURL })
  try {
    const admin = await context.newPage()
    await signIn(admin, ADMIN_EMAIL, ADMIN_PASSWORD)
    await admin.goto('/admin/payment-simulator')
    const card = admin.getByRole('listitem').filter({ has: admin.getByRole('heading', { name: `Đơn ${orderNumber}` }) })
    // The session is created when the customer opens the payment page, so refresh until it is listed.
    await expect(async () => {
      await admin.getByRole('button', { name: 'Làm mới' }).click()
      await expect(card).toBeVisible({ timeout: 2_000 })
    }).toPass({ timeout: 20_000 })
    await card.getByLabel('Kết quả').selectOption(option)
    await card.getByRole('button', { name: 'Gửi sự kiện' }).click()
    await expect(card.getByText('Sự kiện đã lên lịch')).toBeVisible()
  } finally {
    await context.close()
  }
}

async function openPaymentPage(page: Page, orderID: string) {
  await page.getByRole('link', { name: 'Thanh toán' }).click()
  await expect(page).toHaveURL(new RegExp(`/orders/${orderID}/payment$`))
  await expect(page.getByText('Đang chờ kết quả thanh toán…')).toBeVisible()
}

for (const outcome of outcomes) {
  test(`simulator ${outcome.option} event ends the order as ${outcome.status} on the customer's payment page`, async ({ page, request, browser }, testInfo) => {
    let orderID: string | undefined
    try {
      await signInNewCustomer(page, request, `browser-payment-${outcome.option}`)
      orderID = await placeSeedOrder(page)
      const { order_number: orderNumber } = await readOrder(page, orderID)
      await openPaymentPage(page, orderID)

      await sendSimulatorEvent(browser, String(testInfo.project.use.baseURL), orderNumber, outcome.option)

      // The payment page polls the order API; the result shown must be the server's, not the simulator's.
      const result = page.getByRole('region', { name: 'Kết quả thanh toán' })
      await expect(result.getByText(outcome.title)).toBeVisible({ timeout: 20_000 })
      expect((await readOrder(page, orderID)).status).toBe(outcome.status)
      orderID = undefined
    } finally {
      await cancelIfPending(page, orderID)
    }
  })
}
