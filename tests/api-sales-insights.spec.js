import { test, expect } from '@playwright/test'
import { openWorkspacePage } from './helpers/workspace-navigation'

test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en')) })

const owner = {
  access_token: 'access-test',
  refresh_token: 'refresh-test',
  user_info: {
    id: 7,
    email: 'owner@example.test',
    fullName: 'API Owner',
    role: 'TENANT_ADMIN',
    tenant_id: 42,
    subdomain: 'test-store',
  },
}

const salesPayload = {
  periodDays: 7,
  periodLabel: '24/11/2026 – 30/11/2026',
  timezone: 'Asia/Ho_Chi_Minh',
  currency: 'VND',
  generatedAt: '2026-11-30T02:00:00Z',
  earliestOrderAt: '2026-11-24T02:00:00Z',
  latestOrderAt: '2026-11-30T01:00:00Z',
  totalSales: 780000,
  totalOrders: 3,
  totalRefunds: 95000,
  shopee: {
    connected: true,
    shopName: 'Shopee Test Shop',
    sales: 500000,
    orders: 2,
    aov: 250000,
    refunds: 0,
    cancelRate: 0,
    trendPct: 12.5,
    orderSeries: [{ label: '24', count: 1 }, { label: '25', count: 1 }],
    deductions: {
      platformFees: 35000,
      sellerShippingCost: 5000,
      buyerRefunds: 0,
      reverseShippingFee: 0,
      taxAmount: 0,
      otherAdjustments: 0,
      totalDeductions: 40000,
      receivedEstimate: 460000,
      estimated: false,
      snapshotCoverageCount: 2,
    },
    products: [{ skuId: 1, sku: 'SP-01', name: 'Áo thun', units: 2, sales: 500000, mapped: true }],
    unmappedSkuUnits: 0,
    unmappedSkuSales: 0,
  },
  tiktok: {
    connected: true,
    shopName: 'Mộc Lan Fashion',
    sales: 280000,
    orders: 1,
    aov: 280000,
    refunds: 95000,
    cancelRate: 0,
    trendPct: null,
    orderSeries: [{ label: '24', count: 0 }, { label: '25', count: 1 }],
    deductions: {
      platformFees: 32200,
      sellerShippingCost: 5000,
      buyerRefunds: 95000,
      reverseShippingFee: 20000,
      taxAmount: 4200,
      otherAdjustments: 0,
      totalDeductions: 156400,
      receivedEstimate: 123600,
      estimated: false,
      snapshotCoverageCount: 1,
    },
    products: [{ skuId: 2, sku: 'ASM-M', name: 'Áo Sơ Mi · Trắng / M', units: 1, sales: 280000, mapped: true }],
    unmappedSkuUnits: 0,
    unmappedSkuSales: 0,
  },
  chart: [
    { label: '24', shopeeSales: 250000, tiktokSales: 0 },
    { label: '25', shopeeSales: 250000, tiktokSales: 280000 },
  ],
}

async function json(route, data, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify({ success: status < 400, data }),
  })
}

test('Doanh thu renders live TikTok Shop deductions alongside Shopee with reconciled status and coverage ratio', async ({ page }) => {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/auth/login') return json(route, owner)
    if (path === '/api/v1/tenants/subscription/status') return json(route, { status: 'ACTIVE' })
    if (path === '/api/v1/tenants/subscription/summary') return json(route, { isPro: true, planName: 'PRO' })
    if (path === '/api/v1/marketplace-connections/shopee') return json(route, { status: 'CONNECTED', shopName: 'Shopee Test Shop' })
    if (path === '/api/v1/marketplace-connections/tiktok-shop') return json(route, { status: 'CONNECTED', shopName: 'Mộc Lan Fashion' })
    if (path === '/api/v1/ai/insights/sales') return json(route, salesPayload)
    return json(route, {})
  })

  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)

  await openWorkspacePage(page, 'Analytics', 'Sales revenue')

  await expect(page.getByRole('heading', { name: 'TikTok Shop' })).toBeVisible()
  await expect(page.getByText('Mộc Lan Fashion')).toBeVisible()
  for (const platform of ['Shopee', 'TikTok Shop']) await page.getByRole('region', { name: `${platform} sales`, exact: true }).getByRole('tab', { name: 'Estimated net payout', exact: true }).click()
  await expect(page.getByText('Reconciled 1/1 marketplace orders.')).toBeVisible()
  await expect(page.getByText('Reconciled 2/2 marketplace orders.')).toBeVisible()
  await expect(page.getByText('Reconciled', { exact: true })).toHaveCount(2)
  await expect(page.getByText('No financial reconciliation data for orders in this period yet.')).toHaveCount(0)
  await expect(page.getByText(/123[.,]600/)).toBeVisible()
  await expect(page.getByText(/32[.,]200/)).toBeVisible()
  await expect(page.getByText(/20[.,]000/)).toBeVisible()
  await expect(page.getByText('Taxes')).toHaveCount(2)
  await expect(page.getByText(/4[.,]200/)).toBeVisible()
})


test('sales workspace keeps period and custom GMT+7 queries with responsive channel charts', async ({ page }) => {
  const queries = []
  const manyProducts = { ...salesPayload, shopee: { ...salesPayload.shopee, products: Array.from({ length: 30 }, (_, index) => ({ skuId: index + 1, sku: `SP-${index + 1}`, name: index === 0 ? 'Áo thun' : `Product ${index + 1}`, units: 2, sales: 500000 })) } }
  await page.addInitScript(() => sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'test', refreshToken: 'test', account: { id: 7, role: 'TENANT_OWNER', backendRole: 'TENANT_ADMIN', tenantId: 42, name: 'Owner' } })))
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname.endsWith('/insights/sales')) { queries.push(Object.fromEntries(url.searchParams)); return json(route, manyProducts) }
    return json(route, url.pathname.endsWith('/subscription/status') ? { isPro: true } : {})
  })
  await page.goto('/merchant/insights/sales')
  await expect(page.locator('main h1')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Sales revenue', exact: true })).toBeVisible()
  for (const tab of await page.getByRole('tab').all()) await expect(tab).toHaveCSS('border-radius', '0px')
  const shopee = page.getByRole('region', { name: 'Shopee sales', exact: true })
  await shopee.getByRole('tab', { name: 'Orders placed', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Order count for Shopee', exact: true })).toBeVisible()
  await shopee.getByRole('button', { name: 'Shopee next section', exact: true }).click()
  await expect(shopee.getByRole('tab', { name: 'Estimated net payout', exact: true })).toHaveAttribute('aria-selected', 'true')
  const payout = shopee.getByRole('tabpanel', { name: 'Estimated net payout', exact: true })
  await expect(payout).toHaveCSS('overflow-y', 'visible')
  expect(await payout.evaluate(node => node.clientHeight >= node.scrollHeight - 1)).toBe(true)
  await shopee.getByRole('tab', { name: 'Top-selling products', exact: true }).click()
  await expect(shopee.getByText('Áo thun', { exact: true })).toBeVisible()
  const productPanel = shopee.getByRole('tabpanel', { name: 'Top-selling products', exact: true })
  const panelHeight = (await productPanel.boundingBox()).height
  expect(panelHeight).toBeLessThanOrEqual(360)
  expect(await productPanel.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true)
  await productPanel.evaluate(node => { node.scrollTop = node.scrollHeight })
  await expect(shopee.getByText('Product 30', { exact: true })).toBeVisible()
  expect((await productPanel.boundingBox()).height).toBe(panelHeight)
  await page.getByRole('combobox', { name: 'Select reporting period' }).click()
  await page.getByRole('option', { name: '30 days', exact: true }).click()
  await expect.poll(() => queries.at(-1)).toEqual({ periodDays: '30' })
  await page.getByRole('button', { name: 'Custom', exact: true }).click()
  await page.getByLabel('From', { exact: true }).fill('2026-11-26T08:00')
  await page.getByLabel('To', { exact: true }).fill('2026-11-27T09:00')
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect.poll(() => queries.at(-1)).toEqual({ from: '2026-11-26T01:00:00.000Z', to: '2026-11-27T02:00:00.000Z' })
  const calls = queries.length
  await page.getByRole('button', { name: 'Guide', exact: true }).click()
  await expect(page.locator('#sales-guide')).toBeVisible()
  expect(queries.length).toBe(calls)
  await page.getByRole('button', { name: 'Guide', exact: true }).click()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    await expect(shopee.getByRole('tab', { name: 'Top-selling products', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect.poll(async () => { const [panel, region] = await Promise.all([shopee.getByRole('tabpanel', { name: 'Top-selling products', exact: true }).boundingBox(), shopee.boundingBox()]); return panel.x >= region.x && panel.x + panel.width <= region.x + region.width + 1 }).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/sales-workspace-${width}.png`, fullPage: true })
  }
})
