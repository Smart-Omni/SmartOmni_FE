import { test, expect } from '@playwright/test'
import { openWorkspacePage } from './helpers/workspace-navigation'

const shopee = '/api/v1/marketplace-connections/shopee'
const tiktok = '/api/v1/marketplace-connections/tiktok-shop'
const tiktokProducts = '/api/v1/tiktok/products'
const ownerAuth = { access_token: 'api-access', refresh_token: 'api-refresh', user_info: { id: 7, email: 'owner@example.test', fullName: 'API Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'test-store' } }
const report = { runId: 8, status: 'completed', counters: { productsSeen: 2, productsCreated: 2, productsUpdated: 0, productsSkipped: 0, productsFailed: 0, skusCreated: 3, skusLinked: 3, skusUnmatched: 0, skusConflicted: 0 }, items: [] }
const product = { id: 88, name: 'Connected product', description: 'API description' }
const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const fail = (route, status, message) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, message }) })

async function setup(page, handler, role = 'TENANT_ADMIN', pro = false) {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: pro, planName: pro ? 'PRO' : 'FREE' })
    if (path === '/api/v1/auth/login') return ok(route, { ...ownerAuth, user_info: { ...ownerAuth.user_info, role, ...(role === 'SUPER_ADMIN' ? { tenant_id: null, subdomain: null } : {}) } })
    if (path === '/api/v1/users/me') return ok(route, { id: 7, email: 'owner@example.test', full_name: 'API Owner', role, status: 'ACTIVE' })
    if (path === shopee || path === tiktok) return ok(route, null)
    if (path === '/api/v1/products' && route.request().method() === 'GET') return ok(route, { content: [product], totalPages: 1 })
    if (await handler(route, path)) return
    throw new Error('Unexpected API: ' + route.request().method() + ' ' + path)
  })
}
async function login(page) {
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/(merchant\/shops|admin\/profile)$/)
}

test('TikTok OAuth forwards code/state without Shopee shop_id and keeps the selected marketplace', async ({ page, baseURL }) => {
  let callbacks = 0
  await setup(page, async (route, path) => {
    if (path === tiktok + '/authorization') { await ok(route, { authorizationUrl: new URL('/merchant/channels/tiktok/callback?code=tiktok-code&state=tiktok-state', baseURL).href }); return true }
    if (path === tiktok + '/callback') { callbacks++; expect(route.request().headers().authorization).toBe('Bearer api-access'); expect(route.request().postDataJSON()).toEqual({ code: 'tiktok-code', state: 'tiktok-state' }); await ok(route, { status: 'CONNECTED' }); return true }
    return false
  })
  await login(page)
  await page.getByRole('combobox', { name: 'Marketplace', exact: true }).click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  await page.getByRole('button', { name: 'Connect TikTok Shop', exact: true }).click()
  await expect.poll(() => callbacks).toBe(1)
  await expect(page).toHaveURL(/merchant\/shops\?marketplace=tiktok-shop$/)
  await expect(page.getByRole('combobox', { name: 'Marketplace', exact: true })).toHaveText('TikTok Shop')
})

test('TikTok configuration error and callback denial stay visible without fake connection', async ({ page }) => {
  await setup(page, async (route, path) => {
    if (path === tiktok + '/authorization') { await fail(route, 503, 'TikTok authorization is not configured'); return true }
    return false
  })
  await login(page)
  await page.getByRole('combobox', { name: 'Marketplace', exact: true }).click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  await page.getByRole('button', { name: 'Connect TikTok Shop', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('TikTok authorization is not configured')
  await expect(page.getByRole('combobox', { name: 'Marketplace', exact: true })).toHaveCSS('border-radius', '999px')
  await page.screenshot({ path: 'artifacts/shop-channel-select.png' })
  await page.goto('/merchant/channels/tiktok-shop/callback?error=access_denied')
  await expect(page.getByRole('alert')).toHaveText('access_denied')
  await page.goto('/merchant/channels/tiktok/callback?state=missing-code')
  await expect(page.getByRole('alert')).toContainText('Missing TikTok Shop callback parameters')
})

test('TikTok import/warehouse/price operations use only TikTok endpoints', async ({ page }) => {
  const called = []
  await setup(page, async (route, path) => {
    called.push(path)
    if (path === tiktokProducts + '/products/import-runs') { await ok(route, [report]); return true }
    if (path === tiktokProducts + '/products/import') { await ok(route, report); return true }
    if (path === tiktokProducts + '/warehouses/sync') { await ok(route, { warehouses: 2 }); return true }
    if (path === tiktokProducts + '/prices/sync') { await ok(route, { considered: 3, applied: 2, heldAnomaly: 1 }); return true }
    return false
  })
  await login(page)
  await page.goto('/merchant/manager/imports?marketplace=tiktok-shop')
  await page.getByRole('button', { name: 'Synchronize', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Import TikTok Shop products', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Import #8' })).toBeVisible()
  await page.getByRole('dialog').locator('footer').getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Synchronize', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sync warehouses', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('2 warehouses synchronized.')
  await page.getByRole('button', { name: 'Synchronize', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sync prices', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('1 anomalies flagged')
  expect(called).toContain(tiktokProducts + '/products/import')
})

test('admin tenant search/pagination/status and confirmed lock/unlock use documented requests', async ({ page }) => {
  let locked = false
  const queries = []
  await setup(page, async (route, path) => {
    if (path === '/api/v1/tenants') { const url = new URL(route.request().url()); queries.push(Object.fromEntries(url.searchParams)); await ok(route, { content: [{ id: 42, name: 'Tenant One', subdomain: 'tenant-one', status: locked ? 'LOCKED' : 'ACTIVE' }], totalElements: 21, totalPages: 2 }); return true }
    if (path.endsWith('/42/status')) { await ok(route, !locked); return true }
    if (path.endsWith('/42/lock')) { expect(route.request().postDataJSON()).toEqual({ reason: 'Requested review' }); locked = true; await ok(route, null); return true }
    if (path.endsWith('/42/unlock')) { locked = false; await ok(route, null); return true }
    return false
  }, 'SUPER_ADMIN')
  await login(page)
  await page.getByRole('link', { name: 'Tenants', exact: true }).click()
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect.poll(() => queries.some(query => query.page === '1')).toBe(true)
  await page.getByLabel('Search tenants').fill('Tenant')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect.poll(() => queries.some(query => query.page === '0' && query.keyword === 'Tenant')).toBe(true)
  await page.getByRole('button', { name: 'Check status', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('active')
  await page.getByRole('button', { name: 'Lock tenant', exact: true }).click()
  expect(locked).toBe(false)
  await page.getByRole('textbox', { name: 'Lock reason' }).fill('Requested review')
  await page.getByRole('button', { name: 'Confirm lock' }).click()
  await expect(page.getByRole('cell', { name: 'LOCKED', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Unlock tenant', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm unlock' }).click()
  await expect(page.getByRole('cell', { name: 'ACTIVE', exact: true })).toBeVisible()
})

test('merchant cannot call admin tenant APIs by opening admin routes', async ({ page }) => {
  await setup(page, async (_route, path) => { throw new Error('Unauthorized page made request to ' + path) })
  await login(page)
  await page.goto('/admin/tenants')
  await expect(page).toHaveURL(/\/merchant\/shops$/)
  await expect(page.getByRole('heading', { name: 'Tenant directory' })).toHaveCount(0)
})

test('AI reads real response rows, runs forecasts and surfaces dependency failures without mock results', async ({ page }) => {
  let runs = 0
  let broken = false
  await setup(page, async (route, path) => {
    if (path === '/api/v1/ai/forecast/91') { await ok(route, [{ id: 1, forecastDate: '2026-11-01', predictedQuantity: 24, recommendedReorderQty: 12, modelVersionId: 3 }]); return true }
    if (path === '/api/v1/ai/recommendations/91') { await ok(route, [{ id: 2, recommendedSkuId: 92, similarityScore: 0.87 }]); return true }
    if (path === '/api/v1/ai/forecast/run') { runs++; if (broken) await fail(route, 503, 'AI service unavailable'); else await ok(route, null); return true }
    return false
  }, 'TENANT_ADMIN', true)
  await login(page)
  await openWorkspacePage(page, 'Insights', 'AI insights PRO')
  await page.getByLabel('SKU ID', { exact: true }).fill('91')
  await page.getByRole('button', { name: 'View insights' }).click()
  await expect(page.getByRole('cell', { name: '2026-11-01' })).toBeVisible()
  await expect(page.getByRole('cell', { name: '0.87' })).toBeVisible()
  await page.getByRole('button', { name: 'Run demand forecast' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Forecast request completed' })).toBeVisible()
  expect(runs).toBe(1)
  broken = true
  await page.getByRole('button', { name: 'Run demand forecast' }).click()
  await expect(page.getByRole('alert')).toHaveText('AI service unavailable')
  await expect(page.getByText('Forecast request completed. Refresh the selected SKU to view any available results.')).toHaveCount(0)
})

test('order lookup sends the marketplace and reference, clears previous result on failure', async ({ page }) => {
  let missing = false
  await setup(page, async (route, path) => {
    if (path === '/api/v1/orders/track') {
      const params = new URL(route.request().url()).searchParams
      expect(params.get('platform')).toBe('TIKTOK_SHOP')
      expect(params.get('orderId')).toBe('TT-1042')
      if (missing) await fail(route, 404, 'Order not found')
      else await ok(route, { platformOrderId: 'TT-1042', platform: 'TIKTOK_SHOP', status: 'SHIPPED', customerName: 'Lookup Buyer', trackingNumber: 'TRACK1', totalAmount: 100000 })
      return true
    }
    return false
  })
  await login(page)
  await openWorkspacePage(page, 'Orders', 'Order lookup')
  await page.getByRole('combobox', { name: 'Marketplace', exact: true }).selectOption('TIKTOK_SHOP')
  await page.getByLabel('Marketplace order reference').fill(' TT-1042 ')
  await page.getByRole('button', { name: 'Look up order', exact: true }).click()
  await expect(page.getByText('Lookup Buyer', { exact: true })).toBeVisible()
  missing = true
  await page.getByRole('button', { name: 'Look up order', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Order not found')
  await expect(page.getByText('Lookup Buyer', { exact: true })).toHaveCount(0)
})

for (const width of [375, 1440]) {
  test(`new merchant API pages remain usable without mock data at ${width}px`, async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height: 1000 })
    await setup(page, async (route, path) => {
      if (path !== '/api/v1/products/unified') return false
      await ok(route, { content: [], totalPages: 0 })
      return true
    }, 'TENANT_ADMIN', true)
    await login(page)
    for (const [group, label, heading] of [
      ['Catalog & stock', 'Products', 'Products & Channel Mapping'],
      ['Insights', 'AI insights PRO', 'Demand forecasts & product recommendations'],
      ['Orders', 'Order lookup', 'Look up a marketplace order'],
    ]) {
      await openWorkspacePage(page, group, label)
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    expect(errors).toEqual([])
  })
}
