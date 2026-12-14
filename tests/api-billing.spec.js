import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})

const base = '/api/v1/tenants/subscription'
const now = new Date('2026-12-01T02:00:00Z')
const ok = (route, data) => route.fulfill({ json: { success: true, data } })

async function setup(page) {
  const state = {
    summary: { isPro: false, planName: 'FREE' },
    invoices: [], invoiceCalls: 0, invoiceGate: null,
    status: 'PENDING', statusCalls: 0, onStatus: null,
    checkoutCount: 0, expiresIn: 900_000,
  }
  await page.clock.install({ time: now })
  await page.addInitScript(() => {
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({
      accessToken: 'billing-access', refreshToken: 'billing-refresh',
      account: { id: 7, name: 'Billing Owner', role: 'TENANT_OWNER', backendRole: 'TENANT_ADMIN', roleLabel: 'Tenant Owner', tenantId: 42, source: 'api' },
    }))
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === `${base}/status`) return ok(route, state.summary)
    if (path === `${base}/invoices`) {
      state.invoiceCalls += 1
      if (state.invoiceGate) await state.invoiceGate
      return ok(route, state.invoices)
    }
    if (path === `${base}/checkout`) {
      state.checkoutCount += 1
      const checkoutTime = await page.evaluate(() => Date.now())
      return ok(route, {
        orderCode: `BILLING-${state.checkoutCount}`, amount: 499000,
        memo: `PRO BILLING ${state.checkoutCount}`, accountHolder: 'SMARTOMNI',
        expiresAt: new Date(checkoutTime + state.expiresIn).toISOString(),
        qrUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
      })
    }
    if (path.startsWith(`${base}/orders/`) && path.endsWith('/status')) {
      state.statusCalls += 1
      if (state.onStatus) return state.onStatus(route, path)
      return ok(route, { status: state.status, planName: 'PRO' })
    }
    throw new Error(`Unexpected API: ${path}`)
  })
  return state
}

async function openCheckout(page) {
  const showPro = page.getByRole('button', { name: 'Show SmartOmni Pro plan', exact: true })
  if (await showPro.count()) await showPro.click()
  await page.getByRole('button', { name: 'Upgrade to SmartOmni Pro (499,000 ₫)', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('Waiting for bank transfer...', { exact: true })).toBeVisible()
}

async function openBilling(page) {
  await page.goto('/merchant/billing')
  await expect(page.getByRole('region', { name: 'Plans & upgrades', exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
}

test('initial billing load completes and payment success reloads invoices and the plan', async ({ page }) => {
  const state = await setup(page)
  let releaseInvoices
  state.invoiceGate = new Promise(resolve => { releaseInvoices = resolve })
  await openBilling(page)
  await expect(page.getByText('Loading invoices...', { exact: true })).toBeVisible()
  releaseInvoices()
  await expect(page.getByText('No invoices yet.', { exact: false })).toBeVisible()
  const initialInvoiceCalls = state.invoiceCalls
  await openCheckout(page)

  state.summary = { isPro: true, planName: 'PRO', daysRemaining: 30 }
  state.invoices = [{ id: 1, invoiceNumber: 'INV-PAID', status: 'PAID', amount: 499000 }]
  state.status = 'PAID'
  await page.clock.runFor(2500)
  await expect(page.getByRole('heading', { name: 'Payment successful!', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Start using Pro', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pro plan active', exact: true })).toBeDisabled()
  await expect(page.getByRole('cell', { name: 'INV-PAID', exact: true })).toBeVisible()
  expect(state.invoiceCalls).toBe(initialInvoiceCalls + 1)
})

test('parent renders keep the countdown, and closing stops polling and resets the next session', async ({ page }) => {
  const state = await setup(page)
  await openBilling(page)
  await openCheckout(page)
  await page.clock.runFor(2000)
  await expect(page.getByText('Valid for: 14:58', { exact: true })).toBeVisible()
  // Exercise the parent filter update without dismissing the modal payment session.
  await page.locator('[role="combobox"][aria-label="Invoice status"]').evaluate(element => element.click())
  await page.getByRole('option', { name: 'Pending', exact: true }).evaluate(element => element.click())
  await expect(page.getByText('Valid for: 14:58', { exact: true })).toBeVisible()
  await page.clock.runFor(1000)
  await expect(page.getByText('Valid for: 14:57', { exact: true })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  const callsAtClose = state.statusCalls
  await page.clock.runFor(10_000)
  expect(state.statusCalls).toBe(callsAtClose)

  await openCheckout(page)
  await expect(page.getByRole('img', { name: 'VietQR payment BILLING-2', exact: true })).toBeVisible()
  await expect(page.getByText('Valid for: 15:00', { exact: true })).toBeVisible()
})

test('a late result from a closed checkout cannot mark the next checkout as paid', async ({ page }) => {
  const state = await setup(page)
  let releaseOldStatus
  const oldStatus = new Promise(resolve => { releaseOldStatus = resolve })
  state.onStatus = async (route, path) => {
    if (path.includes('/BILLING-1/')) {
      await oldStatus
      return ok(route, { status: 'PAID', planName: 'PRO' })
    }
    return ok(route, { status: 'PENDING' })
  }
  await openBilling(page)
  await openCheckout(page)
  await page.clock.runFor(2500)
  await expect.poll(() => state.statusCalls).toBe(1)
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await openCheckout(page)
  const response = page.waitForResponse(url => url.url().endsWith('/BILLING-1/status'))
  releaseOldStatus()
  await response
  await page.clock.runFor(2500)
  await expect.poll(() => state.statusCalls).toBe(2)
  await expect(page.getByRole('img', { name: 'VietQR payment BILLING-2', exact: true })).toBeVisible()
  await expect(page.getByText('Waiting for bank transfer...', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Payment successful!', exact: true })).toHaveCount(0)
})

for (const source of ['countdown', 'server']) {
  test(`expired checkout stops timers and polling (${source})`, async ({ page }) => {
    const state = await setup(page)
    if (source === 'countdown') state.expiresIn = 1000
    else state.status = 'EXPIRED'
    await openBilling(page)
    await openCheckout(page)
    await page.clock.runFor(source === 'countdown' ? 1000 : 2500)
    await expect(page.getByRole('heading', { name: 'Payment session expired', exact: true })).toBeVisible()
    const callsAtExpiry = state.statusCalls
    await page.clock.runFor(10_000)
    expect(state.statusCalls).toBe(callsAtExpiry)
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).first().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}


test('billing keeps plans before invoices in one workspace and remains usable on mobile', async ({ page }) => {
  const state = await setup(page)
  state.summary = { isPro: true, planName: 'PRO', periodEnd: '2026-12-31', daysRemaining: 27 }
  state.invoices = [
    { id: 1, invoiceNumber: 'INV-PAID', status: 'PAID', amount: 499000, paymentCode: 'PRO0001', period: 'December 2026' },
    { id: 2, invoiceNumber: 'INV-PENDING', status: 'PENDING', amount: 499000, paymentCode: 'PRO0002' },
  ]
  await openBilling(page)
  const table = page.getByRole('table', { name: 'Invoice history' })
  await expect(table).toBeVisible()
  const overview = page.getByRole('region', { name: 'Subscription & Billing', exact: true })
  await expect(overview).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(overview.getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(overview.getByRole('table', { name: 'Invoice history' })).toBeVisible()
  await expect(page.locator('main h1')).toHaveCount(1)
  const plans = page.getByRole('region', { name: 'Plans & upgrades' })
  await expect(overview.getByRole('region', { name: 'Plans & upgrades' })).toBeVisible()
  await expect(plans).toHaveCSS('border-top-width', '0px')
  await expect(plans).toHaveCSS('border-left-width', '0px')
  expect((await plans.boundingBox()).y).toBeLessThan((await table.boundingBox()).y)
  await expect(page.getByRole('combobox', { name: 'Invoice status' })).toHaveCSS('border-radius', '999px')
  await page.getByRole('combobox', { name: 'Invoice status' }).click()
  await page.getByRole('option', { name: 'Pending', exact: true }).click()
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table).toContainText('INV-PENDING')
  await page.getByRole('combobox', { name: 'Invoice status' }).click()
  await page.getByRole('option', { name: 'All statuses', exact: true }).click()
  for (const width of [1440, 1280, 375]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const pro = plans.locator('[data-plan="pro"]')
    await expect(pro.getByRole('img', { name: 'CURRENT PLAN' })).toHaveCount(1)
    await expect(plans.locator('[data-plan="free"] [aria-label="CURRENT PLAN"]')).toHaveCount(0)
    await expect(pro).toHaveCSS('border-radius', '20px')
    await expect(pro).toHaveCSS('background-color', 'rgb(23, 23, 23)')
    await expect(plans.locator('[data-plan="free"]')).toHaveCSS('border-radius', '20px')
    await page.screenshot({ path: `artifacts/billing-b-${width}.png`, fullPage: true })
  }
  await table.getByRole('button', { name: 'Details', exact: true }).first().click()
  await expect(page.getByRole('dialog')).toContainText('PRO0001')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'vi'))
  await page.clock.resume()
  await page.reload()
  await expect(page.getByRole('table', { name: 'Lịch sử hóa đơn' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/billing-b-vi-375.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: 'artifacts/billing-b-vi-1440.png', fullPage: true })
})

test('early renewal keeps the Pro checkout action and animated rim supports reduced motion', async ({ page }) => {
  const state = await setup(page)
  state.summary = { isPro: true, planName: 'PRO', daysRemaining: 4, canRenewEarly: true, periodEnd: '2026-12-05' }
  await openBilling(page)
  await expect(page.getByRole('button', { name: 'Renew Pro', exact: true })).toBeEnabled()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const rim = page.locator('[data-plan="pro"]')
  await expect(rim).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', { name: 'Renew Pro', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('Waiting for bank transfer...', { exact: true })).toBeVisible()
  expect(state.checkoutCount).toBe(1)
})


test('flipping plan cards changes only the preview and preserves the current subscription', async ({ page }) => {
  const state = await setup(page)
  await openBilling(page)
  await expect(page.getByText('No invoices yet.', { exact: false })).toBeVisible()
  const cards = page.getByRole('region', { name: 'Plans & upgrades' })
  await expect(cards.locator('[data-plan="free"]')).toHaveAttribute('aria-hidden', 'false')
  await expect(cards.locator('[data-plan="free"]').getByRole('img', { name: 'CURRENT PLAN' })).toHaveCount(1)
  await expect(cards.locator('[data-plan="pro"]').locator('[aria-label="CURRENT PLAN"]')).toHaveCount(0)
  await expect(cards.getByRole('heading', { name: 'Free CURRENT PLAN', exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/billing-card-free-sun.png', fullPage: true })
  await page.getByRole('button', { name: 'Show SmartOmni Pro plan', exact: true }).click()
  await expect(cards.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()
  await expect(cards.getByRole('button', { name: 'Upgrade to SmartOmni Pro (499,000 ₫)', exact: true })).toBeEnabled()
  await expect(cards.getByRole('img', { name: 'CURRENT PLAN' })).toHaveCount(0)
  await expect(page.getByRole('definition').first()).toHaveText('Free Tier')
  expect(state.checkoutCount).toBe(0)
  await page.clock.resume()
  await page.screenshot({ path: 'artifacts/billing-card-pro.png', fullPage: true })
  const flipBack = page.getByRole('button', { name: 'Show Free plan', exact: true })
  await flipBack.focus()
  await flipBack.press('Enter')
  await expect(cards.getByRole('heading', { name: 'Free CURRENT PLAN', exact: true })).toBeVisible()
  await expect(cards.getByRole('button', { name: 'Active', exact: true })).toBeDisabled()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(cards.locator('[data-show-pro]')).toHaveCSS('transition-property', 'none')
  await page.setViewportSize({ width: 375, height: 900 })
  await page.screenshot({ path: 'artifacts/billing-card-free-sun-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Show SmartOmni Pro plan', exact: true }).click()
  await expect(cards.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/billing-card-pro-mobile.png', fullPage: true })
  expect(state.checkoutCount).toBe(0)
})


test('invoice detail popup is compact, square and keeps payment references readable', async ({ page }) => {
  const state = await setup(page)
  state.summary = { isPro: true, planName: 'PRO', periodEnd: '2026-12-31' }
  state.invoices = [{ id: 3, invoiceNumber: 'INV-3', status: 'PAID', amount: 499000, paymentCode: 'PRO000300003', gatewayTransactionId: '56577', period: '2026-12-02 - 2027-01-02', paidAt: '2026-12-02T02:02:27Z', dueDate: '2026-12-02' }]
  await openBilling(page)
  await page.getByRole('button', { name: 'Details', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('border-radius', '0px')
  await expect(dialog).toContainText('PRO000300003')
  await expect(dialog).toContainText('56577')
  await expect(dialog.getByText('Paid', { exact: true })).toHaveCSS('color', 'rgb(39, 103, 73)')
  await expect(dialog.getByText('Paid', { exact: true })).toHaveCSS('border-top-style', 'dashed')
  await expect(dialog.getByRole('button', { name: 'Copy', exact: true })).toBeVisible()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(async () => { const box = await dialog.boundingBox(); return box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 900 }).toBe(true)
    await page.screenshot({ path: `artifacts/invoice-detail-${width}.png` })
  }
})


test('Pro expiry countdown ticks to zero using the API timestamp without starting checkout', async ({ page }) => {
  const state = await setup(page)
  state.summary = { isPro: true, planName: 'PRO', periodEnd: '2026-12-01T02:00:05Z', daysRemaining: 0 }
  await openBilling(page)
  const timer = page.getByRole('timer', { name: 'Pro time remaining' })
  await expect(timer).toHaveAttribute('data-expiry-kind', 'time')
  await expect(timer).toContainText('sec')
  await page.clock.runFor(6000)
  await expect(timer).toHaveText('Expired')
  await page.clock.runFor(10000)
  await expect(timer).toHaveText('Expired')
  expect(state.checkoutCount).toBe(0)
})

for (const [periodEnd, expected] of [['2026-12-03', '02days'], ['2026-12-01', 'Expires today'], ['2026-11-30', 'Expired']]) {
  test(`date-only Pro expiry stays honest about its precision (${periodEnd})`, async ({ page }) => {
    const state = await setup(page)
    state.summary = { isPro: true, planName: 'PRO', periodEnd }
    await openBilling(page)
    const timer = page.getByRole('timer', { name: 'Pro time remaining' })
    await expect(timer).toHaveAttribute('data-expiry-kind', 'date')
    await expect(timer).toHaveText(expected)
    await expect(timer).not.toContainText('sec')
    if (periodEnd === '2026-12-03') {
      await page.clock.fastForward(86400000)
      await expect(timer).toHaveText('01day')
    }
  })
}

for (const summary of [{ isPro: false, planName: 'FREE', periodEnd: '2026-12-03' }, { isPro: true, planName: 'PRO' }, { isPro: true, planName: 'PRO', periodEnd: 'invalid' }]) {
  test(`expiry countdown hides for free plans or unavailable dates (${JSON.stringify(summary)})`, async ({ page }) => {
    const state = await setup(page)
    state.summary = summary
    await openBilling(page)
    await expect(page.getByRole('timer', { name: 'Pro time remaining' })).toHaveCount(0)
  })
}


test('stale daysRemaining is absent from plan actions and paid invoices do not override a Free status', async ({ page }) => {
  const state = await setup(page)
  state.summary = { isPro: true, planName: 'PRO', daysRemaining: 29, periodEnd: '2026-12-03' }
  state.invoices = [{ id: 1, invoiceNumber: 'INV-OLD', status: 'PAID', amount: 499000 }]
  await openBilling(page)
  await expect(page.getByRole('button', { name: 'Pro plan active', exact: true })).toBeDisabled()
  await expect(page.getByRole('timer', { name: 'Pro time remaining' })).toHaveText('02days')
  await expect(page.getByRole('button', { name: /29 days remaining/ })).toHaveCount(0)
  state.summary = { isPro: false, planName: 'FREE' }
  await page.clock.resume()
  await page.reload()
  await expect(page.getByRole('timer', { name: 'Pro time remaining' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pro plan active', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Show SmartOmni Pro plan', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Upgrade to SmartOmni Pro (499,000 ₫)', exact: true })).toBeEnabled()
})


test('merchant sidebar keeps Pro status and a compact footer across navigation', async ({ page }) => {
  const state = await setup(page)
  state.summary = { isPro: true, planName: 'PRO', daysRemaining: 30 }
  await page.goto('/merchant/billing')
  const sidebar = page.getByRole('complementary')
  await expect(sidebar.getByText('Pro plan', { exact: true })).toBeVisible()
  await expect(sidebar.getByRole('button', { name: /Upgrade/i })).toHaveCount(0)
  const current = sidebar.locator('[aria-current="page"]')
  await expect(current).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(sidebar.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
  await expect(sidebar.getByText('Tenant Owner', { exact: true })).toBeHidden()
  await sidebar.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect(sidebar.getByText('Tenant Owner', { exact: true })).toBeVisible()
  await current.hover()
  await expect(current).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await page.locator('#main-content').evaluate(el => { el.style.minHeight = '1800px' })
  const sidebarHeight = await sidebar.evaluate(el => el.getBoundingClientRect().height)
  expect(sidebarHeight).toBeGreaterThan(1800)
  await page.evaluate(() => window.scrollTo(0, 500))
  await expect(sidebar.getByRole('button', { name: 'Sign out', exact: true })).toBeInViewport()
  await page.evaluate(() => window.dispatchEvent(new Event('subscription-activated')))
  await expect(sidebar.getByRole('button', { name: /Upgrade/i })).toHaveCount(0)
})

test('sidebar upgrade overview and SePay VietQR checkout modals use unified square workspace styling', async ({ page }) => {
  await setup(page)
  await openBilling(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  const sidebar = page.getByRole('complementary')
  await sidebar.getByRole('button', { name: /upgrade/i }).click()

  const overviewDialog = page.getByRole('dialog')
  await expect(overviewDialog).toBeVisible()
  await expect(overviewDialog).toHaveCSS('border-top-left-radius', '0px')
  await expect(overviewDialog.getByRole('button', { name: /cancel/i })).toHaveCount(0)
  const cta = overviewDialog.locator('[data-slot="button"]').last()

  await cta.click()
  const qrDialog = page.getByRole('dialog')
  await expect(qrDialog.getByText('Waiting for bank transfer...', { exact: true })).toBeVisible()
  await expect(qrDialog).toHaveCSS('border-top-left-radius', '0px')
  await expect(qrDialog.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)

  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
