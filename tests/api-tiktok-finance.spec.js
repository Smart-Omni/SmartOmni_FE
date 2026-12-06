import { test, expect } from '@playwright/test'
import { openWorkspacePage } from './helpers/workspace-navigation'

const finance = '/api/v1/tiktok/finance'
const owner = { access_token: 'access-test', refresh_token: 'refresh-test', user_info: { id: 7, email: 'owner@example.test', fullName: 'API Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'test-store' } }
const manager = { ...owner, user_info: { ...owner.user_info, id: 9, email: 'manager@example.test', fullName: 'API Manager', role: 'MANAGER' } }
const shop = { id: 88, shopId: '727720655', shopName: 'Shopee Test Shop', shopRegion: 'VN', status: 'CONNECTED', needsReconnect: false }
const tiktokOrder = (id, status) => ({ order_id: id, order_status: status, recipient_address: { name: `Buyer ${id}` }, payment: { total_amount: 445000 } })

async function json(route, data, status = 200) { await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, data, ...(status >= 400 ? { message: data.message } : {}) }) }) }
async function setup(page, handler = async () => false, auth = owner) {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (await handler(route, path)) return
    if (path === '/api/v1/auth/login') return json(route, auth)
    if (path === '/api/v1/tenants/subscription/status') return json(route, { status: 'ACTIVE' })
    // Order Hub loads Shopee orders before switching to the TikTok channel.
    if (path === '/api/v1/marketplace-connections/shopee/orders') return json(route, [])
    if (path === '/api/v1/marketplace-connections/shopee') return json(route, shop)
    if (path === '/api/v1/marketplace-connections/tiktok-shop') return json(route, { status: 'DISCONNECTED' })
    if (path === '/api/v1/orders') return json(route, { content: [], totalPages: 0, totalElements: 0 })
    throw new Error(`Unexpected API: ${route.request().method()} ${path}`)
  })
}
async function login(page, email = 'owner@example.test') {
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
}

test('escrow is offered except for unpaid orders and shows Not available for unknown fees', async ({ page }) => {
  await setup(page, async (route, path) => {
    if (path === '/api/v1/tiktok/orders') { await json(route, { orders: [tiktokOrder('TT1', 'UNPAID'), tiktokOrder('TT2', 'DELIVERED')] }); return true }
    if (path === finance + '/escrow/TT2') { await json(route, { orderId: 'TT2', escrowAmount: null, buyerTotalAmount: 445000, orderOriginalPrice: 450000, platformDiscount: 20000, sellerDiscount: 0, commissionFee: null, serviceFee: null, transactionFee: null, shippingFee: 15000, refundAmount: null, currency: 'VND', paymentMethod: 'COD' }); return true }
    if (path === '/api/v1/tiktok/cancellations') { await json(route, { cancellations: [] }); return true }
    if (path === '/api/v1/tiktok/returns') { await json(route, { returns: [] }); return true }
    return false
  })
  await login(page)
  await openWorkspacePage(page, 'Orders', 'Orders & shipping')
  await page.getByLabel('Order source').selectOption('TIKTOK')
  await page.getByRole('tab', { name: /All orders/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'View escrow' })).toHaveCount(1)
  await page.getByRole('button', { name: 'View escrow' }).click()
  const dialog = page.getByRole('dialog')
  for (const label of ['Original item total', 'Buyer paid total', 'Platform discount', 'Seller discount', 'Shipping fee', 'Commission fee', 'Transaction fee', 'Service fee', 'Return refund']) await expect(dialog.getByText(label, { exact: true })).toBeVisible()
  await expect(dialog.getByText('Expected payout').locator('..')).toContainText('No data')
  await expect(dialog.getByText('Commission fee').locator('..')).toContainText('No data')
  await expect(dialog.getByText('TikTok does not provide platform fees or the payout amount through its API.')).toBeVisible()
  await expect(dialog.getByText('Currency').locator('..')).toContainText('VND')
  await expect(dialog.getByText('Payment method').locator('..')).toContainText('COD')
})

for (const [name, account] of [['Owner', owner], ['Manager', manager]]) {
  test(name + ' no longer sees TikTok settlements and its old URL never fetches finance', async ({ page }) => {
    let settlementCalls = 0
    await setup(page, async (route, path) => {
      if (path === finance + '/settlements') { settlementCalls++; await json(route, { settlements: [] }); return true }
      return false
    }, account)
    await login(page, account.user_info.email)
    const financeGroup = page.getByRole('button', { name: 'Finance', exact: true })
    if (await financeGroup.count()) await financeGroup.click()
    await expect(page.getByRole('link', { name: 'TikTok settlements', exact: true })).toHaveCount(0)
    await page.goto('/merchant/manager/settlements')
    await expect(page).toHaveURL(/\/merchant\/shops$/)
    expect(settlementCalls).toBe(0)
  })
}
