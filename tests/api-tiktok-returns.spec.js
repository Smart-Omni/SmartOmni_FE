import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})
import { openWorkspacePage } from './helpers/workspace-navigation'

const base = '/api/v1/tiktok/returns'
const auth = { access_token: 'access-test', refresh_token: 'refresh-test', user_info: { id: 7, email: 'owner@example.test', fullName: 'API Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'test-store' } }
const shop = { id: 88, shopId: '727720655', shopName: 'Shopee Test Shop', shopRegion: 'VN', status: 'CONNECTED', needsReconnect: false }
const tiktokReturn = (id, status = 'RETURN_OR_REFUND_REQUEST_PENDING') => ({ return_id: id, order_id: `O-${id}`, return_status: status, return_type: 'RETURN_AND_REFUND', return_reason: 'ecom_wrong_item', return_reason_text: 'Wrong item', refund_amount: { currency: 'VND', refund_total: '150000' }, create_time: 1761800000 })

async function json(route, data, status = 200) { await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, data, ...(status >= 400 ? { message: data.message } : {}) }) }) }
async function setup(page, handler = async () => false) {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (await handler(route, path)) return
    if (path === '/api/v1/auth/login') return json(route, auth)
    if (path === '/api/v1/tenants/subscription/status') return json(route, { status: 'ACTIVE' })
    if (path === '/api/v1/tiktok/aftersale/reasons') return json(route, { returnStatuses: [] })
    if (/\/api\/v1\/tiktok\/returns\/[^/]+\/records$/.test(path)) return json(route, [])
    if (path === '/api/v1/marketplace-connections/shopee') return json(route, shop)
    if (path === '/api/v1/marketplace-connections/tiktok-shop') return json(route, { status: 'DISCONNECTED' })
    if (path === '/api/v1/marketplace-connections/shopee/returns/enriched') return json(route, { returnList: [{ returnSn: 'RET1', orderSn: 'SP1042', status: 'REQUESTED', refundAmount: 100000 }], more: false, total: 1 })
    if (path === '/api/v1/returns') return json(route, { content: [], totalPages: 0 })
    throw new Error(`Unexpected API: ${route.request().method()} ${path}`)
  })
}
async function openTiktokReturns(page) {
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
  await openWorkspacePage(page, 'Orders', 'Returns & refunds')
  await choose(page, 'Return source', 'TikTok Shop')
  await expect(page).toHaveURL(/source=tiktok/)
}
async function choose(page, filter, option) {
  await page.getByRole('combobox', { name: filter, exact: true }).click()
  await page.getByRole('option', { name: option }).click()
}
const list = page => page.getByLabel('TikTok return requests', { exact: true })
async function openRow(page, id) {
  await list(page).getByRole('listitem').filter({ hasText: id }).getByRole('button').click()
  return page.getByRole('region', { name: id, exact: true })
}
const DECISIONS = /approve|reject|accept refund|confirm receipt/i

test('lists TikTok returns with status/order filters and token paging', async ({ page }) => {
  const requests = []
  await setup(page, async (route, path) => {
    if (path !== base) return false
    const params = new URL(route.request().url()).searchParams
    requests.push({ status: params.get('status'), orderId: params.get('orderId'), pageToken: params.get('pageToken') })
    if (params.get('pageToken') === 'cursor-2') await json(route, { next_page_token: null, return_list: [tiktokReturn('R3', 'SOME_NEW_STATUS')] })
    else await json(route, { next_page_token: 'cursor-2', total_count: 3, returns: [tiktokReturn('R1'), tiktokReturn('R2')] })
    return true
  })
  await openTiktokReturns(page)
  await expect(list(page)).toContainText('R1')
  await expect(await openRow(page, 'R1')).toContainText('Wrong item')
  await page.getByRole('button', { name: 'Back to list' }).click()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(list(page)).toContainText('SOME_NEW_STATUS')
  await page.getByRole('button', { name: 'Previous page' }).click()
  await choose(page, 'Return status', 'AWAITING_BUYER_SHIP')
  await page.getByLabel('Quick search').fill(' O-FAR ')
  await page.getByRole('button', { name: 'Search all pages for order ID O-FAR' }).click()
  await expect.poll(() => requests.at(-1)).toEqual({ status: 'AWAITING_BUYER_SHIP', orderId: 'O-FAR', pageToken: null })
  expect(requests.map(item => item.pageToken)).toContain('cursor-2')
})

test('TikTok returns are view only for every status that waits on the seller', async ({ page }) => {
  const returns = [tiktokReturn('R1'), tiktokReturn('R2', 'BUYER_SHIPPED_ITEM'), { ...tiktokReturn('R3'), return_type: 'REFUND' }]
  await setup(page, async (route, path) => {
    if (path === base) { await json(route, { returns }); return true }
    const item = returns.find(entry => path === `${base}/${entry.return_id}`)
    if (item) { await json(route, { ...item, return_line_items: [{ return_item_id: 'I1', seller_sku: 'AT-RED-M', quantity: 1, refund_amount: { currency: 'VND', refund_total: '150000' } }] }); return true }
    if (path.endsWith('/records')) { await json(route, [{ create_time: 1761800000, role: 'BUYER', event: 'REQUEST', description: 'Buyer asked', note: '', reason_text: 'Wrong item' }]); return true }
    return false
  })
  await openTiktokReturns(page)
  await expect(page.getByText('Handle the request on TikTok Shop')).toBeAttached()
  await choose(page, 'Return stages', /All requests/)
  for (const { return_id: id } of returns) {
    const detail = await openRow(page, id)
    await expect(detail.getByRole('button', { name: 'Review return' })).toBeVisible()
    await expect(detail.getByRole('button', { name: DECISIONS })).toHaveCount(0)
    await detail.getByRole('button', { name: 'Review return' }).click()
    const dialog = page.getByRole('dialog', { name: `Return ${id}` })
    await expect(dialog).toContainText('View only.')
    await expect(dialog.getByRole('row', { name: /AT-RED-M/ })).toContainText('150,000')
    await expect(dialog.getByRole('cell', { name: 'BUYER', exact: true })).toBeVisible()
    await expect(dialog.getByRole('button', { name: DECISIONS })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
})

test('409 not connected links to TikTok shop connection', async ({ page }) => {
  await setup(page, async (route, path) => {
    if (path === base) { await json(route, { message: 'TikTok Shop is not connected' }, 409); return true }
    return false
  })
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
  await page.goto('/merchant/manager/returns?source=tiktok')
  await expect(page.getByRole('region', { name: 'TikTok Shop is not connected', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Connect TikTok Shop', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops\?marketplace=tiktok-shop$/)
})

test('groups requests by stage', async ({ page }) => {
  await setup(page, async (route, path) => {
    if (path !== base) return false
    await json(route, { returns: [tiktokReturn('R1'), tiktokReturn('R2', 'BUYER_SHIPPED_ITEM'), { ...tiktokReturn('R3'), arbitration_status: 'IN_ARBITRATION' }, tiktokReturn('R4', 'RETURN_OR_REFUND_REQUEST_COMPLETE')] })
    return true
  })
  await openTiktokReturns(page)
  await expect(list(page)).toContainText('R1')
  await page.getByRole('combobox', { name: 'Return stages', exact: true }).click()
  for (const name of ['Needs action (1)', 'Return in transit (1)', 'In arbitration (1)', 'Completed / Closed (1)', 'All requests (4)']) {
    await expect(page.getByRole('option', { name, exact: true })).toBeVisible()
  }
  await page.getByRole('option', { name: 'Return in transit (1)', exact: true }).click()
  await expect(list(page).getByRole('listitem')).toHaveCount(1)
  await expect(list(page)).toContainText('R2')
})

test('records a TikTok warehouse inspection without promising a restock', async ({ page }) => {
  const record = { id: 5, external_return_id: 'R1', platform: 'TIKTOK_SHOP', return_type: 'RETURN_AND_REFUND', status: 'APPROVED', marketplace_status: 'BUYER_SHIPPED_ITEM', inspection_result: 'PENDING', restocked: false, items: [{ id: 1, item_name: 'Shirt', quantity_returned: 1 }] }
  let body
  await setup(page, async (route, path) => {
    if (path === base) { await json(route, { returns: [tiktokReturn('R1', 'BUYER_SHIPPED_ITEM')] }); return true }
    if (path === '/api/v1/returns') { await json(route, { content: [record], totalPages: 1 }); return true }
    if (path === '/api/v1/returns/5') { await json(route, record); return true }
    if (path === '/api/v1/returns/5/inspection') { body = route.request().postDataJSON(); await json(route, record); return true }
    return false
  })
  await openTiktokReturns(page)
  await page.getByRole('button', { name: /^Awaiting inspection/ }).click()
  await (await openRow(page, 'R1')).getByRole('button', { name: 'Inspect', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('recorded only')
  await expect(page.getByRole('dialog')).toContainText('Inspection results are saved in SmartOmni only.')
  await page.getByLabel('Inspection result').selectOption('MATCHED')
  await page.getByRole('button', { name: 'Save inspection' }).click()
  await expect(page.getByText('Inspection saved.')).toBeVisible()
  expect(body).toEqual({ result: 'MATCHED' })
})
