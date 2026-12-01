import { test, expect } from '@playwright/test'
import { openWorkspacePage } from './helpers/workspace-navigation'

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
  await expect(page.getByText('Đã đối soát 1/1 đơn từ sàn.')).toBeVisible()
  await expect(page.getByText('Đã đối soát 2/2 đơn từ sàn.')).toBeVisible()
  await expect(page.getByText('Từ đối soát')).toHaveCount(2)
  await expect(page.getByText('Chưa có snapshot tài chính cho các đơn trong kỳ.')).toHaveCount(0)
  await expect(page.getByText('123.600')).toBeVisible()
  await expect(page.getByText('32.200')).toBeVisible()
  await expect(page.getByText('20.000')).toBeVisible()
  await expect(page.getByText('Thuế')).toHaveCount(2)
  await expect(page.getByText('4.200')).toBeVisible()
})
