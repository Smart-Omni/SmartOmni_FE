import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})
import { openWorkspacePage } from './helpers/workspace-navigation'

const shopee = '/api/v1/marketplace-connections/shopee'
const auth = { access_token: 'access-test', refresh_token: 'refresh-test', user_info: { id: 7, email: 'owner@example.test', fullName: 'API Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'test-store' } }
const shopeeReturn = (returnSn, status = 'REQUESTED') => ({ returnSn, orderSn: `O-${returnSn}`, status, createTime: 1761800000, refundAmount: 100000, needsLogistics: true, items: [{ itemId: 1, name: 'Returned product', variationSku: 'SKU-001', quantity: 1, itemPrice: 100000 }] })
const record = (id, externalId, inspected = false) => ({
  id, external_return_id: externalId, platform_order_id: `O-${externalId || id}`, platform: 'SHOPEE', return_type: 'PHYSICAL_RETURN',
  status: inspected ? 'COMPLETED' : 'REQUESTED', inspection_result: inspected ? 'MATCHED' : 'PENDING', restocked: inspected,
})

async function json(route, data, status = 200) { await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, data, ...(status >= 400 ? { message: data.message } : {}) }) }) }
async function open(page, handler) {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (await handler(route, path, url.searchParams)) return
    if (path === '/api/v1/auth/login') return json(route, auth)
    if (path === '/api/v1/tenants/subscription/status') return json(route, { status: 'ACTIVE' })
    if (path === shopee) return json(route, { id: 88, shopId: '727720655', status: 'CONNECTED', needsReconnect: false })
    if (path === '/api/v1/marketplace-connections/tiktok-shop') return json(route, { status: 'DISCONNECTED' })
    throw new Error(`Unexpected API: ${route.request().method()} ${path}`)
  })
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
  await openWorkspacePage(page, 'Orders', 'Returns & refunds')
}
const requests = page => page.getByLabel('Shopee return requests', { exact: true })
const openRow = async (page, id) => {
  await requests(page).getByRole('listitem').filter({ hasText: id }).getByRole('button').click()
  return page.getByRole('region', { name: id, exact: true })
}
const closeDrawer = page => page.getByRole('button', { name: 'Back to list' }).click()
const DECISIONS = /accept refund|partial refund|dispute return|approve|reject/i
const unmatched = page => page.getByLabel('Unmatched warehouse returns', { exact: true }).locator('table')

test('joins warehouse records by return number and keeps unmatched pending inspections reachable', async ({ page }) => {
  const warehousePages = []
  await open(page, async (route, path, params) => {
    if (path === shopee + '/returns/enriched') { await json(route, { returnList: [shopeeReturn('RET1'), shopeeReturn('RET2', 'CLOSED'), shopeeReturn('RET3')], more: false, total: 3 }); return true }
    if (path === '/api/v1/returns') {
      warehousePages.push(params.get('page'))
      const content = params.get('page') === '0' ? [record(1, 'RET1', true), record(2, 'RET2')] : [record(3, 'OTHER'), record(4, null)]
      await json(route, { content, totalPages: 2 })
      return true
    }
    return false
  })
  let detail = await openRow(page, 'RET1')
  await expect(detail).toContainText('Matched')
  await expect(detail.getByRole('button', { name: 'View inspection' })).toBeVisible()
  await closeDrawer(page)
  detail = await openRow(page, 'RET3')
  await expect(detail.getByRole('button', { name: /inspect/i })).toHaveCount(0)
  await closeDrawer(page)
  await expect(requests(page)).not.toContainText('RET2')
  await page.getByRole('button', { name: /^Awaiting inspection/ }).click()
  await expect(requests(page).getByRole('listitem')).toHaveCount(1)
  detail = await openRow(page, 'RET2')
  await expect(detail.getByRole('button', { name: 'Inspect' })).toBeVisible()
  await closeDrawer(page)
  await expect(unmatched(page).locator('tbody tr')).toHaveCount(2)
  await expect(unmatched(page)).toContainText('OTHER')
  expect(warehousePages).toContain('1')
})

test('shows requests when warehouse records fail to load', async ({ page }) => {
  await open(page, async (route, path) => {
    if (path === shopee + '/returns/enriched') { await json(route, { returnList: [shopeeReturn('RET1')], more: false, total: 1 }); return true }
    if (path === '/api/v1/returns') { await json(route, { message: 'Warehouse offline' }, 500); return true }
    return false
  })
  await expect(await openRow(page, 'RET1')).toContainText('Unavailable')
  await closeDrawer(page)
  await expect(page.getByText('Warehouse inspections could not be loaded', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Awaiting inspection/ }).locator('..').locator('strong')).toHaveText('—')
})

test('Shopee returns are view only in the drawer and the detail dialog', async ({ page }) => {
  await open(page, async (route, path) => {
    if (path === shopee + '/returns/enriched') { await json(route, { returnList: [shopeeReturn('RET1'), { ...shopeeReturn('RET2', 'PROCESSING'), reverseDeliveredAt: 1761900000 }, { ...shopeeReturn('RET3', 'ACCEPTED'), needsLogistics: false }], more: false, total: 3 }); return true }
    if (path === '/api/v1/returns') { await json(route, { content: [], totalPages: 0 }); return true }
    return false
  })
  await expect(page.getByText('Handle the request on Shopee')).toBeAttached()
  for (const [id, status] of [['RET1', 'Awaiting seller'], ['RET2', 'Awaiting confirmation'], ['RET3', 'instant refund']]) {
    const detail = await openRow(page, id)
    await expect(detail).toContainText(status)
    await expect(detail.getByRole('button', { name: DECISIONS })).toHaveCount(0)
    await detail.getByRole('button', { name: 'Review return' }).click()
    const dialog = page.getByRole('dialog', { name: `Return ${id}` })
    await expect(dialog).toContainText('Processing history')
    await expect(dialog.getByRole('button', { name: DECISIONS })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
})

test('filters by status and pages through Shopee returns', async ({ page }) => {
  const queries = []
  await open(page, async (route, path, params) => {
    if (path === shopee + '/returns/enriched') {
      queries.push({ pageNo: params.get('pageNo'), status: params.get('status') })
      const second = params.get('pageNo') === '2'
      await json(route, { returnList: [shopeeReturn(second ? 'RET51' : 'RET1', params.get('status') || 'REQUESTED')], more: !second, total: 51 })
      return true
    }
    if (path === '/api/v1/returns') { await json(route, { content: [], totalPages: 0 }); return true }
    return false
  })
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(requests(page)).toContainText('RET51')
  await page.getByRole('combobox', { name: 'Return status', exact: true }).click()
  await page.getByRole('option', { name: 'CLOSED', exact: true }).click()
  await expect(requests(page)).toContainText('RET1')
  await expect(page.getByRole('combobox', { name: 'Return stages' })).toContainText('All requests')
  expect(queries.at(-1)).toEqual({ pageNo: '1', status: 'CLOSED' })
})

test('opens return details in a drawer on desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await open(page, async (route, path) => {
    if (path === shopee + '/returns/enriched') { await json(route, { returnList: [shopeeReturn('RET1'), shopeeReturn('RET2')], more: false, total: 2 }); return true }
    if (path === '/api/v1/returns') { await json(route, { content: [], totalPages: 0 }); return true }
    return false
  })
  await expect(page.getByRole('heading', { name: 'Returns & refunds', exact: true })).toBeVisible()
  await expect(requests(page).getByRole('listitem')).toHaveCount(2)
  for (const size of [{ width: 1440, height: 1000 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(size)
    const detail = await openRow(page, 'RET1')
    await expect(detail).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/returns-${size.width}.png` })
    await closeDrawer(page)
    await expect(detail).toBeHidden()
  }
})

test('TikTok uses the same controls and is view only', async ({ page }) => {
  await open(page, async (route, path) => {
    if (path === shopee + '/returns/enriched') { await json(route, { returnList: [], more: false }); return true }
    if (path === '/api/v1/returns') { await json(route, { content: [], totalPages: 0 }); return true }
    if (path === '/api/v1/tiktok/aftersale/reasons') { await json(route, { returnStatuses: [] }); return true }
    if (path === '/api/v1/tiktok/returns') { await json(route, { returns: [{ return_id: 'TKRET1', order_id: 'TKORDER1', return_status: 'RETURN_OR_REFUND_REQUEST_PENDING', return_type: 'RETURN_AND_REFUND', refund_amount: { currency: 'VND', refund_total: '150000' } }] }); return true }
    return false
  })
  await page.getByRole('combobox', { name: 'Return source', exact: true }).click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  const list = page.getByLabel('TikTok return requests', { exact: true })
  await expect(list).toContainText('TKRET1')
  await expect(page.getByRole('combobox', { name: 'Return stages', exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Quick search', exact: true }).fill('missing')
  await expect(page.getByText('No returns match your filters.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear search', exact: true }).click()
  await list.getByRole('listitem').getByRole('button').click()
  const detail = page.getByRole('region', { name: 'TKRET1', exact: true })
  await expect(detail.getByRole('button', { name: 'Review return' })).toBeVisible()
  await expect(detail.getByRole('button', { name: DECISIONS })).toHaveCount(0)
  await page.screenshot({ path: 'artifacts/returns-tiktok.png' })
})
