import { test, expect } from '@playwright/test'

const ownerAuth = {
  access_token: 'api-access',
  refresh_token: 'api-refresh',
  user_info: {
    id: 7,
    email: 'owner@example.test',
    fullName: 'API Owner',
    role: 'TENANT_ADMIN',
    tenant_id: 42,
    subdomain: 'test-store',
  },
}

const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })

test('Sales Calendar works on FREE plan: loads month, saves JOIN decision, creates shop event, and views past impact', async ({ page }) => {
  let decision = null
  const shopEvents = []

  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (!path.startsWith('/api/')) return route.continue()

    if (path === '/api/v1/auth/login') return ok(route, ownerAuth)
    if (path === '/api/v1/users/me') return ok(route, { id: 7, email: 'owner@example.test', full_name: 'API Owner', role: 'TENANT_ADMIN', status: 'ACTIVE' })
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    if (path === '/api/v1/tenants/subscription/invoices') return ok(route, [])
    if (path === '/api/v1/inventory') {
      return ok(route, {
        content: [{ skuId: 101, skuCode: 'SKU-101', productName: 'Áo thun Cotton', availableQuantity: 45 }],
        totalPages: 1,
      })
    }

    if (path === '/api/v1/ai/calendar/month' && method === 'GET') {
      const year = Number(url.searchParams.get('year'))
      const month = Number(url.searchParams.get('month'))
      const pad = String(month).padStart(2, '0')
      return ok(route, {
        year,
        month,
        timezone: 'Asia/Ho_Chi_Minh',
        seasonNotes: [{ eventKey: 'season:year-end', name: 'Mùa mua sắm cao điểm cuối năm · 9.9–12.12', platform: 'BOTH', startDate: `${year}-${pad}-01`, endDate: `${year}-${pad}-28`, kind: 'Theo mùa', templateKey: 'year-end', prediction: { predictedUpliftPct: 200, confidence: 'HIGH', source: 'HISTORICAL_SAME_TYPE', sampleEventCount: 3, sampleEventNames: ['Ngày đôi 11.11'], baselineDailyUnits: 2.4, estimatedDailyUnits: 7.2 } }],
        events: [
          {
            eventKey: `platform:${year}-double-${month}`,
            id: null,
            templateKey: `${year}-double-${month}`,
            source: 'platform',
            name: `Ngày đôi ${month}.${month}`,
            platform: 'BOTH',
            kind: 'Lịch sàn',
            eventType: null,
            startDate: `${year}-${pad}-05`,
            endDate: `${year}-${pad}-05`,
            discountPercent: null,
            expectedUpliftPct: 80,
            appliesTo: 'ALL',
            skuIds: [],
            details: null,
            decision,
            isPast: true,
            isOngoing: false,
          },
          {
            eventKey: 'live:shopee-discount:99',
            id: null,
            templateKey: null,
            source: 'marketplace_live',
            name: 'Flash Sale Sàn Shopee',
            platform: 'SHOPEE',
            kind: 'Livestream sàn',
            eventType: 'LIVESTREAM_DISCOUNT',
            startDate: `${year}-${pad}-12`,
            endDate: `${year}-${pad}-12`,
            discountPercent: 15,
            expectedUpliftPct: null,
            appliesTo: 'ALL',
            skuIds: [],
            details: 'Đồng bộ chỉ đọc từ sàn',
            decision: 'JOIN',
            isPast: false,
            isOngoing: true,
          },
          ...shopEvents,
        ],
      })
    }

    if (path.startsWith('/api/v1/ai/calendar/events/') && path.endsWith('/impact')) {
      return ok(route, {
        eventKey: 'platform:2026-double-11',
        eventName: 'Ngày đôi 11.11',
        platform: 'BOTH',
        startDate: '2026-11-05',
        endDate: '2026-11-05',
        state: 'AVAILABLE',
        baselineQuality: 'CLEAN',
        eventDays: 1,
        baselineDays: 14,
        eventRevenue: 4500000,
        eventOrders: 18,
        eventUnits: 25,
        eventDailyRevenue: 4500000,
        baselineDailyRevenue: 2250000,
        revenueUpliftPct: 100.0,
        eventDailyOrders: 18,
        baselineDailyOrders: 9,
        ordersUpliftPct: 100.0,
        topSkus: [{ skuId: 101, skuCode: 'SKU-101', name: 'Áo thun Cotton', units: 12, revenue: 2400000 }],
      })
    }

    if (path.startsWith('/api/v1/ai/calendar/decisions/') && method === 'PUT') {
      const body = route.request().postDataJSON()
      decision = body.decision
      return ok(route, { decision })
    }

    if (path === '/api/v1/ai/calendar/events' && method === 'POST') {
      const body = route.request().postDataJSON()
      const created = {
        eventKey: 'shop:501',
        id: 501,
        templateKey: null,
        source: 'shop',
        name: body.name,
        platform: body.platform,
        kind: 'Sự kiện shop',
        eventType: body.eventType,
        startDate: body.startDate,
        endDate: body.endDate || body.startDate,
        discountPercent: body.discountPercent,
        expectedUpliftPct: body.expectedUpliftPct,
        appliesTo: body.appliesTo,
        skuIds: body.skuIds || [],
        details: body.details,
        decision: 'JOIN',
        isPast: false,
        isOngoing: false,
      }
      shopEvents.push(created)
      return ok(route, created)
    }

    return ok(route, null)
  })

  await page.addInitScript(() => localStorage.setItem('smartomni_lang', location.pathname === '/auth/login' ? 'en' : 'vi'))
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops/)

  await page.goto('/merchant/insights/sales-calendar')
  await expect(page.getByRole('heading', { name: 'Lịch bán hàng & sự kiện', exact: true })).toBeVisible()
  await expect(page.locator('main h1')).toHaveCount(1)
  const guide = page.getByRole('button', { name: 'Hướng dẫn', exact: true })
  await expect(page.getByText('Lịch sale sàn là mốc tham khảo.')).toBeHidden()
  await guide.click()
  await expect(page.getByText('Lịch sale sàn là mốc tham khảo.')).toBeVisible()
  await guide.click()
  await page.getByRole('button', { name: 'Mốc theo mùa (1)', exact: true }).click()
  await page.getByRole('button', { name: /Mùa mua sắm cao điểm cuối năm/ }).click()
  await expect(page.getByRole('dialog', { name: 'Mùa mua sắm cao điểm cuối năm · 9.9–12.12', exact: true })).toBeVisible()
  const compactDialog = page.getByRole('dialog', { name: 'Mùa mua sắm cao điểm cuối năm · 9.9–12.12', exact: true })
  await expect(compactDialog.getByText('+100%')).toBeVisible()
  await expect(compactDialog.getByText('SKU-101 · Áo thun Cotton', { exact: true })).toBeHidden()
  await compactDialog.getByText('Chi tiết hiệu quả', { exact: true }).click()
  await expect(compactDialog.getByText('SKU-101 · Áo thun Cotton', { exact: true })).toBeVisible()
  await compactDialog.getByText('Chi tiết hiệu quả', { exact: true }).click()
  await compactDialog.getByText('Cơ sở dự báo', { exact: true }).click()
  await expect(compactDialog.getByText(/Dựa trên 3 đợt sale/)).toBeVisible()
  await compactDialog.getByText('Cơ sở dự báo', { exact: true }).click()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(compactDialog.getByRole('button', { name: 'Tham gia', exact: true })).toBeVisible()
    await page.screenshot({ path: `artifacts/sales-calendar-compact-detail-${width}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const monthPicker = page.getByRole('combobox', { name: 'Chọn tháng' })
  const monthName = await monthPicker.textContent()
  await page.getByRole('button', { name: 'Tháng sau', exact: true }).click()
  await page.getByRole('button', { name: 'Tháng trước', exact: true }).click()
  await expect(monthPicker).toHaveText(monthName)
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/sales-calendar-${width}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  // Click platform event, see post-event actual uplift, and mark Tham gia
  await page.locator('button', { hasText: /Ngày đôi/ }).first().click()
  await expect(page.getByText('Hiệu quả thực tế so với ngày thường')).toBeVisible()
  await expect(page.getByText('+100%')).toBeVisible()
  await page.screenshot({ path: 'artifacts/sales-calendar-event.png' })
  await page.getByRole('button', { name: 'Tham gia', exact: true }).click()
  await expect(page.locator('button', { hasText: /Ngày đôi/ }).first()).toContainText('Tham gia')

  // Create custom shop event
  await page.getByRole('button', { name: 'Thêm đợt sale của shop' }).click()
  await page.getByLabel('Tên đợt sale').fill('Livestream Flash Deal')
  const today = new Date()
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-18`
  await page.getByLabel('Ngày bắt đầu').fill(ym)
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const dialog = page.getByRole('dialog')
    const box = await dialog.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
    await page.screenshot({ path: `artifacts/sales-calendar-form-${width}.png` })
  }
  await page.getByRole('button', { name: 'Thêm vào lịch' }).click()
  await expect(page.locator('button', { hasText: 'Livestream Flash Deal' })).toBeVisible()

  // Click read-only live marketplace overlay event and confirm read-only notice
  await page.locator('button', { hasText: 'Flash Sale Sàn Shopee' }).first().click()
  await expect(page.getByText(/Khuyến mãi đang chạy trên sàn \(chỉ đọc/i)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('button', { hasText: 'Flash Sale Sàn Shopee' }).first()).toBeFocused()
})
