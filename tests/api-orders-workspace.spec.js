import { test, expect } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const base = '/api/v1/marketplace-connections/shopee'
const auth = { access_token: 'order-token', refresh_token: 'order-refresh', user_info: { id: 7, email: 'owner@example.test', full_name: 'Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'test-store' } }
const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const now = Math.floor(Date.now() / 1000)
const order = (id, seconds, status = 'READY_TO_SHIP') => ({ orderSn: id, orderStatus: status,
  shipByDate: seconds == null ? null : now + seconds, createTime: now - 3600, updateTime: now - 1800,
  totalAmount: 438000, shippingCarrier: 'SPX Express', buyerUsername: `Buyer ${id}`,
  recipientAddress: { name: `Buyer ${id}`, phone: '0903412889', fullAddress: '128 Nguyen Dinh Chieu, District 3, Ho Chi Minh' },
  items: [{ itemName: 'Áo thun basic cotton', modelName: 'Đen / M', modelSku: `TEE-${id}`, quantityPurchased: 2, discountedPrice: 219000 }],
})
const rows = [order('OVERDUE', -3600), order('URGENT', 3 * 3600), order('SAFE', 28 * 3600), order('MISSING', null), order('COMPLETED', -3600, 'COMPLETED')]
const list = page => page.getByRole('list', { name: 'Order list', exact: true })
const detail = page => page.getByRole('region', { name: 'Order details', exact: true })
const overview = page => page.getByRole('region', { name: 'Shipping deadlines (SLA)', exact: true })
const metric = (page, name) => overview(page).getByRole('button', { name, exact: true }).locator('..').locator('strong')
async function choose(page, label, name) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name }).click()
}
async function setup(page, handler = async () => false) {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (await handler(route, path)) return
    if (path === '/api/v1/auth/login') return ok(route, auth)
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: true, planName: 'PRO' })
    if (path === base || path.endsWith('/tiktok-shop')) return ok(route, { status: 'CONNECTED' })
    if (path === base + '/orders/page') return ok(route, { orders: rows, totalCount: 100, statusCounts: { READY_TO_SHIP: 4, COMPLETED: 96 } })
    if (path === '/api/v1/tiktok/orders') return ok(route, { orders: [{ order_id: 'TIKTOK-MISSING', order_status: 'AWAITING_SHIPMENT', payment: { total_amount: 100000 } }] })
    if (path === '/api/v1/tiktok/cancellations') return ok(route, { cancellations: [] })
    if (path === '/api/v1/tiktok/returns') return ok(route, { returns: [] })
    throw new Error('Unexpected API: ' + route.request().method() + ' ' + path)
  })
  await page.goto('/auth/login')
  await page.getByLabel('Email address', { exact: true }).fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
  await page.goto('/merchant/manager/orders')
  await expect(page.getByRole('combobox', { name: 'Order stage', exact: true })).toContainText('All orders')
  await choose(page, 'Order stage', /^To prepare/)
}

test('SLA overview follows the requested groups and counts matching orders', async ({ page }) => {
  await setup(page)
  await expect(metric(page, 'Orders to prepare')).toHaveText('4')
  await expect(metric(page, 'Overdue')).toHaveText('1')
  await expect(metric(page, 'Urgent (< 6h)')).toHaveText('1')
  await expect(metric(page, 'Due within 24h')).toHaveText('2')
  await expect(metric(page, 'Stuck / Possibly lost')).toHaveText('0')
  await expect(overview(page)).toContainText('SLA excludes 1 pending orders without a deadline')
  await expect(page.getByText('Showing 1–4 of 4 matching orders', { exact: true })).toBeVisible()
  await expect(page.getByText(/Current page .* loaded orders/)).toHaveCount(0)
  await expect(list(page).getByRole('listitem')).toHaveCount(4)
  await overview(page).getByRole('button', { name: 'Overdue', exact: true }).click()
  const selectedFilter = overview(page).getByRole('button', { name: 'Overdue', exact: true })
  await expect(selectedFilter).toHaveAttribute('data-liquid-glass-tab', '')
  await expect(selectedFilter).toHaveCSS('background-image', /linear-gradient/)
  await expect(selectedFilter).toHaveCSS('backdrop-filter', /blur/)
  await expect(list(page).getByRole('listitem')).toHaveCount(1)
  await expect(detail(page)).toContainText('Order OVERDUE')
  await choose(page, 'SLA filter', 'No SLA deadline')
  await expect(detail(page)).toContainText('Order MISSING')
  await expect(detail(page)).toContainText('No SLA deadline provided')
  await expect(detail(page)).not.toContainText('Invalid Date')
  await expect(metric(page, 'Orders to prepare')).toHaveText('4')
})

test('SLA changes at the deadline and invalid deadlines remain unknown', async ({ page }) => {
  await page.clock.install({ time: new Date(now * 1000) })
  await setup(page, async (route, path) => {
    if (path !== base + '/orders/page') return false
    await ok(route, { orders: [order('BOUNDARY', 10), { ...order('INVALID', null), shipByDate: 'bad-date' }, { ...order('ZERO', null), shipByDate: 0 }] })
    return true
  })
  await expect(metric(page, 'Urgent (< 6h)')).toHaveText('1')
  await expect(overview(page)).toContainText('SLA excludes 2 pending orders without a deadline')
  await page.clock.fastForward(31_000)
  await expect(metric(page, 'Overdue')).toHaveText('1')
  await expect(metric(page, 'Urgent (< 6h)')).toHaveText('0')
})

test('selection follows search and filters, details mask PII and bulk selection cannot cross filters', async ({ page }) => {
  await setup(page)
  await expect(list(page)).toBeVisible()
  await page.getByRole('checkbox', { name: 'Select order OVERDUE', exact: true }).check()
  await expect(page.getByText('1 orders selected', { exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Quick search' }).fill('SAFE')
  await expect(page.getByText('1 orders selected', { exact: true })).toHaveCount(0)
  await expect(detail(page)).toContainText('Order SAFE')
  await expect(detail(page)).toContainText('090****889')
  await expect(detail(page)).toContainText('******, District 3, Ho Chi Minh')
  await expect(page.locator('body')).not.toContainText('0903412889')
  await choose(page, 'Order stage', /^Completed/)
  await expect(page.getByText('No orders match your filters.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click()
  await expect(list(page).getByRole('listitem')).toHaveCount(5)
})

test('result paging preserves global SLA metrics and marketplace changes clear old order details', async ({ page }) => {
  await setup(page, async (route, path) => {
    if (path !== base + '/orders/page') return false
    const cursor = new URL(route.request().url()).searchParams.get('cursor')
    await ok(route, { orders: cursor ? [order('PAGE2', null)] : Array.from({ length: 50 }, (_, i) => order(`FIRST-${i}`, 3600)), more: !cursor, nextCursor: cursor ? null : 'p2', totalCount: 51 })
    return true
  })
  await expect(metric(page, 'Orders to prepare')).toHaveText('51')
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(detail(page)).toContainText('Order PAGE2')
  await expect(metric(page, 'Orders to prepare')).toHaveText('51')
  await expect(metric(page, 'Overdue')).toHaveText('0')
  await expect(overview(page)).toContainText('SLA excludes 1 pending orders without a deadline')
  await expect(page.getByText('Showing 51–51 of 51 matching orders', { exact: true })).toBeVisible()
  await choose(page, 'Order source', 'TikTok Shop')
  await expect(detail(page)).toContainText('Order TIKTOK-MISSING')
  await expect(page.getByText('Showing 1–1 of 1 matching orders', { exact: true })).toBeVisible()
  await expect(overview(page)).toContainText('SLA excludes 1 pending orders without a deadline')
})

for (const source of ['Shopee', 'TikTok Shop']) {
  test(`${source} compacts matches from API pages 2, 3 and 5 into result page 1`, async ({ page }) => {
    const cursors = []
    const matches = [2, 3, 5].map(number => `MATCH-${number}`)
    await setup(page, async (route, path) => {
      if (path === '/api/v1/tiktok/returns' && source === 'TikTok Shop') {
        const next = new URL(route.request().url()).searchParams.get('pageToken')
        await ok(route, { returns: (next ? matches.slice(1) : matches.slice(0, 1)).map(id => ({ return_id: `R-${id}`, order_id: id, return_status: 'RETURN_REQUESTED' })), next_page_token: next ? null : 'returns-2' })
        return true
      }
      if (path !== (source === 'Shopee' ? base + '/orders/page' : '/api/v1/tiktok/orders')) return false
      const params = new URL(route.request().url()).searchParams
      const cursor = params.get(source === 'Shopee' ? 'cursor' : 'pageToken')
      cursors.push(cursor)
      const number = Number(cursor || 1)
      const items = Array.from({ length: 12 }, (_, i) => {
        const matched = i === 0 && [2, 3, 5].includes(number)
        const id = matched ? `MATCH-${number}` : `OTHER-${number}-${i}`
        return source === 'Shopee' ? order(id, 3600, matched ? 'TO_RETURN' : 'READY_TO_SHIP')
          : { order_id: id, order_status: matched ? 'DELIVERED' : 'AWAITING_SHIPMENT', create_time: now, rts_sla_time: now + 3600, payment: { total_amount: 100000 } }
      })
      // A repeated order across cursor boundaries must not create duplicate results.
      if (number === 5) items.push(source === 'Shopee' ? order('MATCH-2', null, 'TO_RETURN') : { order_id: 'MATCH-2', order_status: 'DELIVERED' })
      await ok(route, source === 'Shopee'
        ? { orders: items, more: number < 5, nextCursor: number < 5 ? String(number + 1) : null, totalCount: 60 }
        : { orders: items, next_page_token: number < 5 ? String(number + 1) : null, total_count: 60 })
      return true
    })
    if (source === 'TikTok Shop') await choose(page, 'Order source', source)
    await choose(page, 'Order stage', /^All orders/)
    await expect(list(page).getByRole('listitem')).toHaveCount(50)
    await page.getByRole('button', { name: 'Next page', exact: true }).click()
    await expect(list(page).getByRole('listitem')).toHaveCount(10)
    await choose(page, 'Order stage', /^Returns \/ Refunds/)
    await expect(list(page).getByRole('listitem')).toHaveCount(3)
    for (const id of matches) await expect(list(page).getByRole('listitem').filter({ hasText: id })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled()
    await expect(page.getByText('Showing 1–3 of 3 matching orders', { exact: true })).toBeVisible()
    await choose(page, 'Order stage', /^All orders/)
    await page.getByRole('searchbox', { name: 'Quick search' }).fill('MATCH-')
    await expect(list(page).getByRole('listitem')).toHaveCount(3)
    expect(cursors).toEqual([null, '2', '3', '4', '5'])
    await page.getByRole('searchbox', { name: 'Quick search' }).fill('NO-SUCH-ORDER')
    await expect(page.getByText('Showing 0–0 of 0 matching orders', { exact: true })).toBeVisible()
  })
}

test('a later API page failure hides partial results and retry loads the complete result', async ({ page }) => {
  let broken = true
  await setup(page, async (route, path) => {
    if (path !== base + '/orders/page') return false
    const cursor = new URL(route.request().url()).searchParams.get('cursor')
    if (cursor && broken) await route.fulfill({ status: 503, json: { success: false, message: 'Later page unavailable' } })
    else await ok(route, { orders: [order(cursor ? 'SECOND' : 'FIRST', 3600)], more: !cursor, nextCursor: cursor ? null : '2' })
    return true
  })
  await expect(page.getByRole('alert', { name: 'Could not load data' })).toBeVisible()
  await expect(list(page)).not.toBeVisible()
  broken = false
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(list(page).getByRole('listitem')).toHaveCount(2)
})

test('loading and errors show unavailable statistics and retry recovers', async ({ page }) => {
  let broken = true
  let release
  const pending = new Promise(resolve => { release = resolve })
  await setup(page, async (route, path) => {
    if (path !== base + '/orders/page') return false
    await pending
    if (broken) await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Orders API unavailable' }) })
    else await ok(route, { orders: [] })
    return true
  })
  await expect(metric(page, 'Overdue')).toHaveText('—')
  release()
  await expect(page.getByRole('alert', { name: 'Could not load data' })).toBeVisible()
  await expect(metric(page, 'Orders to prepare')).toHaveText('—')
  broken = false
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(metric(page, 'Orders to prepare')).toHaveText('0')
  await expect(page.getByText('No orders match your filters.', { exact: true })).toBeVisible()
})

test('single shipment, batch preparation and sync keep the existing API contracts', async ({ page }) => {
  const shipments = []
  const syncs = []
  await setup(page, async (route, path) => {
    if (path.endsWith('/shipping-parameter')) { await ok(route, { dropoffBranches: [{ branchId: 101, address: 'Post office' }], pickupAddresses: [] }); return true }
    if (path.endsWith('/ship')) { shipments.push({ path, body: route.request().postDataJSON() }); await ok(route, { trackingNumber: 'SPX123' }); return true }
    if (path === base + '/orders/batch-sync') { syncs.push(path); await ok(route, []); return true }
    if (path === '/api/v1/tiktok/orders/sync') { syncs.push(path); await ok(route, { enqueuedCount: 1, totalFetched: 1 }); return true }
    return false
  })
  await expect(detail(page)).toContainText('Order OVERDUE')
  await page.getByRole('button', { name: 'Prepare order', exact: true }).click()
  await choose(page, 'Drop-off branch', 'Post office')
  await page.getByRole('button', { name: 'Confirm shipment', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(shipments[0]).toMatchObject({ path: base + '/orders/OVERDUE/ship', body: { shippingMode: 'dropoff', branchId: 101 } })
  await page.getByRole('button', { name: 'Sync orders', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sync TikTok orders', exact: true }).click()
  await expect.poll(() => syncs).toContain('/api/v1/tiktok/orders/sync')
  await expect(page.getByRole('status').filter({ hasText: 'TikTok' })).toContainText('TikTok')
})

test('shipment form resets pickup slots for a new address and preserves edits on API failure', async ({ page }) => {
  const shipments = []
  await setup(page, async (route, path) => {
    if (path.endsWith('/shipping-parameter')) {
      await ok(route, { dropoffBranches: [{ branchId: 101, address: 'Post office' }], pickupAddresses: [
        { addressId: 901, address: '123 Hanoi', timeSlots: [{ pickupTimeId: 'morning', date: now, timeText: '09:00–12:00' }] },
        { addressId: 902, address: '456 Hanoi', timeSlots: [{ pickupTimeId: 'afternoon', date: now, timeText: '14:00–17:00' }] },
      ] }); return true
    }
    if (path.endsWith('/ship')) {
      shipments.push(route.request().postDataJSON())
      if (shipments.length === 1) await route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Shipment rejected' }) })
      else await ok(route, { trackingNumber: 'SPX123' })
      return true
    }
    return false
  })
  await page.getByRole('button', { name: 'Prepare order', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Confirm shipment', exact: true })
  await expect(confirm).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0)
  await dialog.getByRole('radio', { name: 'Carrier picks up (Pickup)', exact: true }).click()
  await expect(dialog.getByRole('combobox', { name: 'Pickup time slot' })).toBeDisabled()
  await choose(page, 'Pickup address', '123 Hanoi')
  await choose(page, 'Pickup time slot', /09:00–12:00/)
  await expect(confirm).toBeEnabled()
  await choose(page, 'Pickup address', '456 Hanoi')
  await expect(confirm).toBeDisabled()
  await expect(dialog.getByRole('combobox', { name: 'Pickup time slot' })).toContainText('Select a time slot')
  await choose(page, 'Pickup time slot', /14:00–17:00/)
  await expect(dialog.getByRole('combobox', { name: 'Pickup address' })).toHaveCSS('border-radius', '999px')
  await dialog.screenshot({ path: 'artifacts/shipment-form-desktop.png' })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toHaveText('Shipment rejected')
  await expect(dialog.getByRole('combobox', { name: 'Pickup address' })).toContainText('456 Hanoi')
  await expect(dialog.getByRole('combobox', { name: 'Pickup time slot' })).toContainText('14:00–17:00')
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  expect(shipments).toEqual(Array.from({ length: 2 }, () => ({ shippingMode: 'pickup', addressId: 902, pickupTimeId: 'afternoon' })))
})

test('shipment form fits mobile, explains unavailable pickup and allows drop-off without a branch', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  let body
  await setup(page, async (route, path) => {
    if (path.endsWith('/shipping-parameter')) { await ok(route, { pickupAddresses: [], dropoffBranches: [] }); return true }
    if (path.endsWith('/ship')) { body = route.request().postDataJSON(); await ok(route, {}); return true }
    return false
  })
  await page.getByRole('listitem').filter({ hasText: 'OVERDUE' }).getByRole('button').click()
  await page.getByRole('button', { name: 'Prepare order', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Confirm shipment', exact: true })
  await expect(confirm).toBeEnabled()
  await dialog.getByRole('radio', { name: 'Carrier picks up (Pickup)', exact: true }).click()
  await expect(dialog.getByText('The channel has not returned a pickup address. You can use post office drop-off instead.')).toBeVisible()
  await expect(confirm).toBeDisabled()
  await expect(dialog).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await dialog.screenshot({ path: 'artifacts/shipment-form-mobile.png' })
  await dialog.getByRole('radio', { name: 'Drop off at a post office (Drop-off)', exact: true }).click()
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  expect(body).toEqual({ shippingMode: 'dropoff' })
})

test('Shopee cancellation uses the shared form, preserves reason on error and sends the selected code', async ({ page }) => {
  const requests = []
  await setup(page, async (route, path) => {
    if (!path.endsWith('/OVERDUE/cancel')) return false
    requests.push(route.request().postDataJSON())
    if (requests.length === 1) await route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Cancellation rejected' }) })
    else await ok(route, { canceled: true })
    return true
  })
  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Cancel order', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0)
  await choose(page, 'Cancellation reason', 'Requested by the buyer')
  await expect(dialog.getByRole('combobox', { name: 'Cancellation reason' })).toHaveCSS('border-radius', '999px')
  await dialog.screenshot({ path: 'artifacts/cancel-order-form-desktop.png' })
  await dialog.getByRole('button', { name: 'Confirm cancellation', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Cancellation rejected')
  await expect(dialog.getByRole('combobox', { name: 'Cancellation reason' })).toContainText('Requested by the buyer')
  await dialog.getByRole('button', { name: 'Confirm cancellation', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(requests).toEqual([{ cancelReason: 'CUSTOMER_REQUEST' }, { cancelReason: 'CUSTOMER_REQUEST' }])
})

test('TikTok cancellation blocks empty reasons and retries within the mobile form', async ({ page }) => {
  let reasonLoads = 0
  let cancelCalls = 0
  let cancelBody
  await page.setViewportSize({ width: 375, height: 812 })
  await setup(page, async (route, path) => {
    if (path === '/api/v1/tiktok/aftersale/reasons') {
      reasonLoads++
      await ok(route, { sellerCancelReasons: reasonLoads === 1 ? [] : [{ name: 'OUT_OF_STOCK', text: 'OUT_OF_STOCK' }, { name: 'UNDELIVERABLE_AREA', text: 'UNDELIVERABLE_AREA' }] })
      return true
    }
    if (path === '/api/v1/tiktok/cancellations/cancel') { cancelCalls++; cancelBody = route.request().postDataJSON(); await ok(route, { canceled: true }); return true }
    return false
  })
  await choose(page, 'Order source', 'TikTok Shop')
  await list(page).getByRole('button').first().click()
  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Cancel order', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Confirm cancellation', exact: true })
  await expect(confirm).toBeDisabled()
  await expect(dialog.getByText('The channel has not returned any cancellation reasons. Please try again.')).toBeVisible()
  expect(cancelCalls).toBe(0)
  await dialog.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(confirm).toBeEnabled()
  await choose(page, 'Cancellation reason', 'Cannot deliver to this area')
  await expect(dialog.getByRole('combobox', { name: 'Cancellation reason', exact: true })).not.toContainText('UNDELIVERABLE_AREA')
  await expect(dialog).toBeInViewport()
  await dialog.screenshot({ path: 'artifacts/cancel-order-form-mobile.png' })
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  expect(cancelCalls).toBe(1)
  expect(cancelBody).toEqual({ orderId: 'TIKTOK-MISSING', cancelReason: 'UNDELIVERABLE_AREA' })
})

for (const marketplace of ['Shopee', 'TikTok Shop']) {
  test(`${marketplace} cancelled order details display readable reasons and preserve custom text`, async ({ page }) => {
    await setup(page, async (route, path) => {
      if (path === base + '/orders/page') {
        await ok(route, { orders: [
          { ...order('CANCEL-CODE', null, 'CANCELLED'), cancelReason: 'UNDELIVERABLE_AREA' },
          { ...order('CANCEL-TEXT', null, 'CANCELLED'), cancelReason: 'Khách nhắn: giữ nguyên nội dung này.' },
        ] }); return true
      }
      if (path === '/api/v1/tiktok/orders') {
        await ok(route, { orders: [
          { order_id: 'CANCEL-CODE', order_status: 'CANCELLED', cancel_reason: 'UNDELIVERABLE_AREA' },
          { order_id: 'CANCEL-TEXT', order_status: 'CANCELLED', cancel_reason: 'Khách nhắn: giữ nguyên nội dung này.' },
        ] }); return true
      }
      return false
    })
    if (marketplace !== 'Shopee') await choose(page, 'Order source', marketplace)
    await choose(page, 'Order stage', /^Cancelled/)
    await list(page).getByRole('listitem').filter({ hasText: 'CANCEL-CODE' }).getByRole('button').click()
    await page.evaluate(async () => (await import('/src/shared/i18n/index.js')).setLang('vi'))
    const details = page.getByRole('region', { name: 'Chi tiết đơn hàng', exact: true })
    await expect(details).toContainText('Lý do hủy: Không thể giao đến khu vực này')
    await expect(details).not.toContainText('UNDELIVERABLE_AREA')
    await page.getByRole('listitem').filter({ hasText: 'CANCEL-TEXT' }).getByRole('button').click()
    await expect(details).toContainText('Khách nhắn: giữ nguyên nội dung này.')
  })
}

for (const width of [1440, 1280, 375]) {
  test(`workspace fits ${width}px with square rows, pill controls and usable details`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await setup(page)
    await expect(list(page)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const active = list(page).getByRole('button').first()
    await expect(active).toHaveCSS('border-radius', '0px')
    await expect(page.getByRole('searchbox', { name: 'Quick search' })).toHaveCSS('border-radius', '999px')
    await expect(page.getByRole('combobox', { name: 'Order stage', exact: true })).toHaveCSS('border-radius', '999px')
    await page.getByRole('searchbox', { name: 'Quick search' }).focus()
    await expect(page.getByRole('searchbox', { name: 'Quick search' })).toHaveCSS('outline-style', 'none')
    if (width < 800) {
      await expect(detail(page)).not.toBeVisible()
      await active.click()
      await expect(detail(page)).toBeVisible()
      await page.getByRole('button', { name: 'Back to orders', exact: true }).click()
      await expect(active).toBeFocused()
    } else {
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true)
      await expect(page.getByRole('button', { name: 'Prepare order', exact: true })).toBeInViewport()
    }
    await page.screenshot({ path: `artifacts/orders-workspace-${width}.png`, fullPage: true })
  })
}

test('filters and action menus work with a keyboard and keep focus inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await setup(page)
  const source = page.getByRole('combobox', { name: 'Order source', exact: true })
  await source.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('option', { name: 'TikTok Shop', exact: true })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(source).toBeFocused()
  const sync = page.getByRole('button', { name: 'Sync orders', exact: true })
  await sync.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Sync TikTok orders', exact: true })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(sync).toBeFocused()
})

test('Vietnamese SLA labels match the requested groups without the loaded-page line', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await setup(page)
  await page.evaluate(async () => (await import('/src/shared/i18n/index.js')).setLang('vi'))
  const sla = page.getByRole('region', { name: 'Tổng quan hạn giao hàng (SLA)', exact: true })
  await expect(sla).toBeVisible()
  await expect(sla.getByRole('button')).toHaveText(['Quá hạn', 'Gấp (< 6 giờ)', 'Hạn trong 24 giờ', 'Tồn đọng / Nghi thất lạc', 'Đơn chờ chuẩn bị'])
  await expect(sla).not.toContainText('đơn đã tải')
  await expect(page.getByRole('button', { name: 'Chuẩn bị hàng', exact: true }).first()).toBeVisible()
  await page.screenshot({ path: 'artifacts/orders-workspace-vi.png', fullPage: true })
  // A static copy of the real rendered page lets the layout probe measure the authenticated screen.
  const snapshot = await page.evaluate(() => {
    const css = Array.from(document.styleSheets).map(sheet => {
      try { return Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n') } catch { return '' }
    }).join('\n')
    const body = document.body.cloneNode(true)
    body.querySelectorAll('script').forEach(script => script.remove())
    body.querySelectorAll('img').forEach(img => { img.src = new URL(img.getAttribute('src'), location.href).href })
    return `<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${location.origin}/"><style>${css}</style></head>${body.outerHTML}</html>`
  })
  await writeFile('artifacts/orders-workspace-review.html', snapshot)
})
