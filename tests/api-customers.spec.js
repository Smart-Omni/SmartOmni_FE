import { test, expect } from '@playwright/test'

const base = '/api/v1/loyalty'
const date = '2026-12-01T00:00:00Z'
const ok = (route, data) => route.fulfill({ json: { success: true, data } })
const lan = {
  customerId: 5, memberCode: 'A1B2C3D4E5', fullName: 'Lan Nguyen', email: 'l***@x.test', phone: '+84****567',
  emailVerified: true, contactConsent: false, joinedAt: date, totalPoints: 550, tier: 'Gold', claimedOrders: 1,
  totalSpent: 550000, lastClaimedAt: date,
}

async function prepare(page, role, handlers) {
  await page.addInitScript(role => {
    localStorage.setItem('smartomni_lang', 'en')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({
      accessToken: 'test-access', refreshToken: 'test-refresh',
      account: { id: 1, name: 'Test user', role, tenantId: 42, tenantDomain: 'test-shop' },
    }))
  }, role)
  await page.route('**/api/v1/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    const handle = handlers[route.request().method() + ' ' + pathname]
    if (!handle) throw new Error('Unexpected API request: ' + pathname)
    return handle(route)
  })
}

const listHandler = seen => route => {
  const params = new URL(route.request().url()).searchParams
  seen?.push(Object.fromEntries(params))
  const content = params.get('q') === 'nobody' ? [] : [lan]
  return ok(route, { content, page: 0, size: 20, totalElements: content.length, totalPages: content.length, summary: { members: 3, earned: 1, consented: 0 } })
}

for (const role of ['TENANT_OWNER', 'TENANT_MANAGER']) {
  test(`${role} lists customers and opens one`, async ({ page }) => {
    const seen = []
    await prepare(page, role, {
      ['GET ' + base + '/customers']: listHandler(seen),
      ['GET ' + base + '/customers/5']: route => ok(route, {
        customer: lan, spendByPlatform: [{ platform: 'shopee', orders: 1, amount: 550000 }],
        orders: [{ orderId: 9, platform: 'shopee', platformOrderId: 'ORD-1', amount: 550000, points: 550, claimedAt: date }],
        vouchers: [{ id: 2, campaignName: 'Gold 10%', platform: 'shopee', code: 'GOLD10', status: 'issued', requestedAt: date }],
      }),
    })
    await page.goto('/merchant/customers')
    await expect(page.getByRole('link', { name: 'Customers', exact: true })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'l***@x.test' })).toBeVisible()
    expect(seen[0]).toMatchObject({ earned: 'true', page: '0', size: '20' })

    await page.getByRole('searchbox').fill('nobody')
    await expect(page.getByText('No matching customers.')).toBeVisible()
    await page.getByRole('searchbox').fill('')
    await page.getByRole('button', { name: 'Lan Nguyen' }).click()
    await expect(page).toHaveURL(/customer=5/)
    await expect(page.getByRole('note')).toContainText('masked')
    await expect(page.getByRole('rowheader', { name: 'ORD-1' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'GOLD10' })).toBeVisible()
    await page.setViewportSize({ width: 375, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('button', { name: 'Customer list' }).click()
    await expect(page.getByRole('button', { name: 'Lan Nguyen' })).toBeVisible()
  })
}

test('package QR card points at the shop sign-up page', async ({ page }) => {
  await prepare(page, 'TENANT_OWNER', { ['GET ' + base + '/customers']: listHandler() })
  await page.goto('/merchant/customers')
  await page.getByRole('button', { name: 'Package QR card' }).click()
  await expect(page.getByRole('img', { name: /test-shop\..*\/auth\/register\/customer$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Print QR card' })).toBeEnabled()
})
