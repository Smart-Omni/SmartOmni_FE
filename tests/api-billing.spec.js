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
  await page.getByRole('button', { name: 'Upgrade to SmartOmni Pro (499,000 ₫)', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('Waiting for bank transfer...', { exact: true })).toBeVisible()
}

async function openBilling(page) {
  await page.goto('/merchant/billing')
  await expect(page.getByRole('heading', { name: 'Plans & upgrades', exact: true })).toBeVisible()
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
  await expect(page.getByRole('button', { name: 'Pro plan active (30 days remaining)', exact: true })).toBeDisabled()
  await expect(page.getByRole('cell', { name: 'INV-PAID', exact: true })).toBeVisible()
  expect(state.invoiceCalls).toBe(initialInvoiceCalls + 1)
})

test('parent renders keep the countdown, and closing stops polling and resets the next session', async ({ page }) => {
  const state = await setup(page)
  await openBilling(page)
  await openCheckout(page)
  await page.clock.runFor(2000)
  await expect(page.getByText('Valid for: 14:58', { exact: true })).toBeVisible()
  await page.getByLabel('Invoice status').selectOption('PENDING')
  await expect(page.getByText('Valid for: 14:58', { exact: true })).toBeVisible()
  await page.clock.runFor(1000)
  await expect(page.getByText('Valid for: 14:57', { exact: true })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click()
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
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click()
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
