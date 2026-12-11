import { expect, test } from '@playwright/test'

import { cancelIfPending, placeSeedOrder, signInNewCustomer } from './support/customer-checkout'

type Notification = {
  order_id: string
  read_at: string | null
}

test('customer opens an order notification and marks it read by keyboard', async ({ page, request }) => {
  let orderID: string | undefined
  try {
    await signInNewCustomer(page, request, 'browser-notification')
    orderID = await placeSeedOrder(page)

    await expect.poll(async () => {
      const response = await page.request.get('/api/notifications?limit=20')
      if (!response.ok()) return false
      const pageData = await response.json() as { items: Notification[] }
      return pageData.items.some((item) => item.order_id === orderID)
    }, { timeout: 20_000 }).toBe(true)

    await page.goto('/notifications')
    await expect(page.getByRole('heading', { level: 1, name: 'Thông báo' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const list = page.getByRole('list', { name: 'Danh sách thông báo' })
    const card = list.getByRole('listitem').filter({ hasText: 'Đơn hàng đã được tạo và đang chờ thanh toán.' })
    await card.getByRole('link', { name: 'Xem đơn' }).click()
    await expect(page).toHaveURL(`/orders/${orderID}`)
    await expect(page.getByRole('heading', { level: 1, name: /^Đơn / })).toBeVisible()

    await page.goto('/notifications')
    const reopenedCard = page.getByRole('list', { name: 'Danh sách thông báo' })
      .getByRole('listitem').filter({ hasText: 'Đơn hàng đã được tạo và đang chờ thanh toán.' })

    const markRead = reopenedCard.getByRole('button', { name: 'Đánh dấu đã đọc' })
    await markRead.focus()
    await page.keyboard.press('Enter')
    await expect(reopenedCard.getByText('Đã đọc', { exact: true })).toBeVisible()
    await expect(reopenedCard.getByRole('link', { name: 'Xem đơn' })).toBeFocused()

    const response = await page.request.get('/api/notifications?limit=20')
    const pageData = await response.json() as { items: Notification[] }
    expect(pageData.items.find((item) => item.order_id === orderID)?.read_at).not.toBeNull()
  } finally {
    await cancelIfPending(page, orderID)
  }
})
