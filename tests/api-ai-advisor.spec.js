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
const err = (route, status, code, message) => route.fulfill({
  status,
  contentType: 'application/json',
  body: JSON.stringify({ success: false, code, message }),
})

test('AI pagination resets with filters and new results, and simulations use the newest snapshot period', async ({ page }) => {
  const products = Array.from({ length: 25 }, (_, i) => ({
    skuId: i + 1, skuCode: `REG-${String(i + 1).padStart(2, '0')}`,
    name: `${i < 15 ? 'Áo' : 'Quần'} kiểm thử ${i + 1}`, status: 'SAFE', marginStatus: 'SAFE',
    available: 50, onHand: 50, reserved: 0, unitsSold: 7, previousUnits: 7,
    baselineVelocity: 1, effectiveVelocity: 1, coverDays: 50, leadTimeDays: 7,
    daysPastLeadTime: 43, suggestedReorderQty: 0, estimatedReorderCost: 0,
    willStockoutDuringCampaign: false, extraReorderUnits: 0,
  }))
  const snapshot = { id: 1, periodDays: 7, includeCalendarUplift: true, products, summary: { totalActiveSkus: 25 }, upcomingEvents: [] }
  const simulations = []
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/auth/login') return ok(route, ownerAuth)
    if (path.endsWith('/subscription/status')) return ok(route, { isPro: true, planName: 'PRO' })
    if (path.endsWith('/snapshots/latest')) return ok(route, snapshot)
    if (path.endsWith('/snapshots')) return ok(route, { ...snapshot, id: 2, periodDays: 30 })
    if (path.endsWith('/planning-configs')) return ok(route, { tenantDefault: { leadTimeDays: 7, safetyStockDays: 3, moq: 1 }, skuOverrides: [] })
    if (path.includes('/calendar/')) return ok(route, { events: [] })
    if (path.endsWith('/margin-check')) return ok(route, { items: products, lossRiskCount: 0, lowMarginCount: 0, missingCostCount: 0 })
    if (path.endsWith('/what-if')) {
      const body = route.request().postDataJSON()
      simulations.push(body)
      return ok(route, { ...body, items: products, stockoutRiskCount: 0, totalExtraReorderUnits: 0 })
    }
    return ok(route, {})
  })
  await loginAsOwner(page)
  await page.goto('/merchant/forecasts')
  const pagination = page.getByRole('navigation', { name: 'Phân trang bảng', exact: true })
  const pageButton = number => pagination.getByRole('button', { name: `Trang ${number}`, exact: true })
  await pageButton(2).click()
  await expect(pageButton(2)).toHaveAttribute('aria-current', 'page')
  await page.getByPlaceholder(/Tìm.*SKU/).fill('Áo')
  await expect(pageButton(1)).toHaveAttribute('aria-current', 'page')
  await page.getByPlaceholder(/Tìm.*SKU/).fill('')
  await pageButton(2).click()
  await page.getByRole('button', { name: /Tạo phân tích mới/ }).click()
  await expect(pageButton(1)).toHaveAttribute('aria-current', 'page')

  await page.getByRole('tab', { name: /Lợi nhuận/ }).click()
  await pageButton(2).click()
  await page.getByPlaceholder(/Tìm.*SKU/).fill('Áo')
  await expect(pageButton(1)).toHaveAttribute('aria-current', 'page')

  await page.getByRole('tab', { name: /Giả lập chiến dịch/ }).click()
  await page.getByRole('button', { name: /Chạy mô phỏng/ }).click()
  await pageButton(2).click()
  await page.getByRole('button', { name: /Chạy mô phỏng/ }).click()
  await expect(pageButton(1)).toHaveAttribute('aria-current', 'page')
  expect(simulations).toHaveLength(2)
  expect(simulations.every(request => request.periodDays === 30)).toBe(true)
})

async function loginAsOwner(page) {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', location.pathname === '/auth/login' ? 'en' : 'vi'))
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops/)
}

test('AI Advisor shows PRO upgrade gate on FREE plan (403 FEATURE_NOT_AVAILABLE)', async ({ page }) => {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()

    if (path === '/api/v1/auth/login') return ok(route, ownerAuth)
    if (path === '/api/v1/users/me') return ok(route, { id: 7, email: 'owner@example.test', full_name: 'API Owner', role: 'TENANT_ADMIN', status: 'ACTIVE' })
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    if (path === '/api/v1/tenants/subscription/invoices') return ok(route, [])
    if (path.startsWith('/api/v1/ai/advisor/')) {
      return err(route, 403, 'FEATURE_NOT_AVAILABLE', 'Tính năng AI Advisor chỉ dành cho gói SmartOmni Pro.')
    }
    return ok(route, {})
  })

  await loginAsOwner(page)
  await page.goto('/merchant/forecasts')

  await expect(page.getByText('Tính năng dành cho gói SmartOmni Pro')).toBeVisible()
  const upgradeLink = page.getByRole('link', { name: /Nâng cấp gói SmartOmni Pro/i })
  await expect(upgradeLink).toHaveAttribute('href', '/merchant/billing')
})

test('AI Advisor PRO flow: generates snapshot, edits planning config, chats with Gemini, and handles 503 gracefully', async ({ page }) => {
  let savedSnapshot = null
  let tenantDefaultConfig = {
    id: null, skuId: null, skuCode: null, productName: null,
    leadTimeDays: 7, safetyStockDays: 3, safetyStockUnits: null, moq: 1, costPrice: null,
    configSource: 'SYSTEM_DEFAULT', updatedAt: null,
  }
  const conversations = []
  const messagesByConv = {}
  let chatCallCount = 0

  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (!path.startsWith('/api/')) return route.continue()

    if (path === '/api/v1/auth/login') return ok(route, ownerAuth)
    if (path === '/api/v1/users/me') return ok(route, { id: 7, email: 'owner@example.test', full_name: 'API Owner', role: 'TENANT_ADMIN', status: 'ACTIVE' })
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: true, planName: 'PRO' })
    if (path === '/api/v1/tenants/subscription/invoices') return ok(route, [])

    if (path === '/api/v1/ai/advisor/snapshots/latest' && method === 'GET') {
      return ok(route, savedSnapshot)
    }

    if (path === '/api/v1/ai/advisor/snapshots' && method === 'POST') {
      const body = route.request().postDataJSON()
      savedSnapshot = {
        id: 88,
        periodDays: body.periodDays || 7,
        effectiveDays: body.periodDays || 7,
        generatedAt: '2026-11-30T03:00:00Z',
        availableHistoryDays: 45,
        insufficientHistory: false,
        partialHistory: false,
        historyErrorCode: null,
        includeCalendarUplift: Boolean(body.includeCalendarUplift),
        summary: {
          totalActiveSkus: 1,
          warningSkuCount: 1,
          urgentSkuCount: 1,
          totalSuggestedReorderUnits: 36,
          estimatedReorderCost: 3600000,
          unmappedOrderLines: 1,
          unmappedUnits: 3,
          upcomingEventCount: 1,
        },
        upcomingEvents: [
          {
            eventKey: 'platform:2026-double-12',
            name: 'Ngày đôi 12.12',
            platform: 'BOTH',
            startDate: '2026-12-12',
            endDate: '2026-12-12',
            appliesTo: 'ALL',
            skuIds: [],
            upliftPct: 80,
            upliftSource: 'EVENT_EXPECTED',
          },
        ],
        products: [
          {
            skuId: 101,
            skuCode: 'ET-NT-01',
            name: 'Túi tote Everyday',
            basePrice: 199000,
            available: 50,
            onHand: 60,
            reserved: 10,
            unitsSold: 70,
            previousUnits: 50,
            shopeeUnits: 42,
            tiktokUnits: 28,
            baselineVelocity: 10.0,
            eventMultiplier: body.includeCalendarUplift ? 1.23 : 1.0,
            effectiveVelocity: body.includeCalendarUplift ? 12.3 : 10.0,
            coverDays: 4.07,
            leadTimeDays: tenantDefaultConfig.leadTimeDays,
            safetyStockDays: tenantDefaultConfig.safetyStockDays,
            safetyStockUnits: null,
            resolvedSafetyUnits: 37,
            moq: tenantDefaultConfig.moq,
            costPrice: 100000,
            configSource: tenantDefaultConfig.configSource,
            reorderPoint: 99,
            shortage: 49,
            suggestedReorderQty: 60,
            daysPastLeadTime: -2.93,
            trendPct: 40.0,
            appliedEventNames: body.includeCalendarUplift ? ['Ngày đôi 12.12'] : [],
          },
        ],
      }
      return ok(route, savedSnapshot)
    }

    if (path === '/api/v1/ai/advisor/planning-configs' && method === 'GET') {
      return ok(route, { tenantDefault: tenantDefaultConfig, skuOverrides: [] })
    }

    if (path === '/api/v1/ai/advisor/planning-configs/default' && method === 'PUT') {
      const body = route.request().postDataJSON()
      tenantDefaultConfig = {
        ...tenantDefaultConfig,
        ...body,
        id: 1,
        configSource: 'TENANT_DEFAULT',
        updatedAt: '2026-11-30T03:05:00Z',
      }
      return ok(route, tenantDefaultConfig)
    }

    if (path === '/api/v1/ai/advisor/conversations' && method === 'GET') {
      return ok(route, conversations)
    }

    if (path === '/api/v1/ai/advisor/conversations' && method === 'POST') {
      const created = {
        id: 501,
        title: 'Cuộc trò chuyện mới',
        activeSnapshotId: 88,
        messageCount: 0,
        createdAt: '2026-11-30T03:10:00Z',
        updatedAt: '2026-11-30T03:10:00Z',
      }
      conversations.unshift(created)
      messagesByConv[created.id] = []
      return ok(route, created)
    }

    if (path === '/api/v1/ai/advisor/conversations/501' && method === 'GET') {
      const conv = conversations.find(c => c.id === 501)
      return ok(route, { ...conv, messages: messagesByConv[501] || [] })
    }

    if (path === '/api/v1/ai/advisor/conversations/501/messages' && method === 'POST') {
      chatCallCount += 1
      const body = route.request().postDataJSON()
      if (chatCallCount === 2) {
        return err(route, 503, 'AI_LLM_NOT_CONFIGURED', 'Chưa cấu hình GEMINI_API_KEY trên hệ thống.')
      }
      const userMsg = { id: 1001, role: 'user', content: body.message, contextMeta: {}, createdAt: '2026-11-30T03:11:00Z' }
      const assistantMsg = {
        id: 1002,
        role: 'assistant',
        content: 'Bạn nên ưu tiên nhập 60 sp cho ET-NT-01 trước Ngày đôi 12.12.',
        contextMeta: { snapshotId: 88, snapshotPeriodDays: 7, upcomingEventCount: 1, model: 'gemini-3.5-flash-lite' },
        createdAt: '2026-11-30T03:11:01Z',
      }
      messagesByConv[501] = [...(messagesByConv[501] || []), userMsg, assistantMsg]
      const conv = conversations.find(c => c.id === 501)
      conv.title = body.message
      conv.messageCount = messagesByConv[501].length
      return ok(route, { conversation: conv, userMessage: userMsg, assistantMessage: assistantMsg })
    }

    if (path === '/api/v1/ai/advisor/margin-check' && method === 'POST') {
      const body = route.request().postDataJSON()
      return ok(route, {
        discountPercent: body.discountPercent,
        avgPlatformFeeRatePct: 10.0, shopeeFeeRatePct: 10.0, tiktokFeeRatePct: 12.5, shopeeFeeRateSource: 'FINANCE_SNAPSHOTS', tiktokFeeRateSource: 'FINANCE_SNAPSHOTS',
        feeRateSource: 'FINANCE_SNAPSHOTS',
        lossRiskCount: 1,
        lowMarginCount: 0,
        missingCostCount: 0,
        items: [
          {
            skuId: 101,
            skuCode: 'ET-NT-01',
            name: 'Túi tote Everyday',
            basePrice: 199000,
            discountedPrice: 149250,
            estimatedFeeAmount: 14925,
            costPrice: 140000,
            netProfitPerUnit: -5675,
            netMarginPct: -3.8,
            status: 'LOSS_RISK',
          },
        ],
      })
    }

    if (path === '/api/v1/ai/advisor/what-if' && method === 'POST') {
      const body = route.request().postDataJSON()
      return ok(route, {
        periodDays: body.periodDays || 7,
        upliftPct: body.upliftPct,
        campaignDays: body.campaignDays,
        discountPercent: body.discountPercent,
        avgPlatformFeeRatePct: 10.0, shopeeFeeRatePct: 10.0, tiktokFeeRatePct: 12.5, shopeeFeeRateSource: 'FINANCE_SNAPSHOTS', tiktokFeeRateSource: 'FINANCE_SNAPSHOTS',
        stockoutRiskCount: 1,
        totalExtraReorderUnits: 24,
        estimatedExtraCapital: 2400000,
        items: [
          {
            skuId: 101,
            skuCode: 'ET-NT-01',
            name: 'Túi tote Everyday',
            available: 50,
            baselineVelocity: 10.0,
            simulatedCampaignVelocity: 20.0,
            projectedCampaignUnits: 60,
            baselineCoverDays: 5.0,
            simulatedCoverDays: 2.5,
            projectedStockoutDate: '2026-12-02',
            willStockoutDuringCampaign: true,
            baselineReorderQty: 24,
            simulatedReorderQty: 48,
            extraReorderUnits: 24,
            estimatedCampaignRevenue: 10746000,
            estimatedCampaignNetProfit: 3671400,
            marginStatus: 'SAFE',
          },
        ],
      })
    }

    return ok(route, {})
  })

  await loginAsOwner(page)
  await page.goto('/merchant/forecasts')

  // Generate first snapshot
  await page.getByRole('button', { name: /Tạo phân tích đầu tiên/i }).click()
  await expect(page.getByRole('heading', { name: 'Túi tote Everyday', exact: true })).toBeVisible()
  await expect(page.getByText(/1 sự kiện Lịch sale ảnh hưởng chu kỳ nhập hàng/i)).toBeVisible()
  await expect(page.getByText('3 sản phẩm chưa khớp SKU')).toBeVisible()
  await page.getByText('Hướng dẫn', { exact: true }).click()
  await expect(page.getByText(/Tồn khả dụng = tồn kho trừ giữ chỗ/)).toBeVisible()
  await page.getByText('Hướng dẫn', { exact: true }).click()

  // Keep the drawer pinned to the viewport edge in dev and production CSS.
  const skuDetailsButton = page.getByRole('button', { name: 'Xem chi tiết', exact: true })
  await skuDetailsButton.click()
  const skuDialog = page.getByRole('dialog', { name: 'Túi tote Everyday', exact: true })
  await expect(skuDialog.getByRole('heading', { name: 'Cách tính lượng nhập' })).toBeVisible()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const box = await skuDialog.boundingBox()
    expect(Math.abs(box.x + box.width - width)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.height - 900)).toBeLessThanOrEqual(1)
    await expect(skuDialog.getByRole('heading', { name: 'Túi tote Everyday', exact: true })).toBeInViewport()
    await expect(skuDialog.getByRole('button', { name: 'Hỏi OmniKat', exact: true })).toBeVisible()
    await page.screenshot({ path: `artifacts/ai-sku-detail-${width}.png` })
  }
  await page.keyboard.press('Escape')
  await expect(skuDialog).toHaveCount(0)
  await expect(skuDetailsButton).toBeFocused()
  await page.setViewportSize({ width: 1440, height: 900 })
  await skuDetailsButton.click()
  await skuDialog.getByRole('button', { name: 'Chỉnh tham số & giá vốn', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Phạm vi tham số nhập hàng' })).toHaveText('ET-NT-01 · Túi tote Everyday')
  await page.getByRole('button', { name: 'Đóng cửa sổ tham số' }).click()
  await skuDetailsButton.click()
  await skuDialog.getByRole('button', { name: 'Hỏi OmniKat', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'OmniKat', exact: true })).toBeVisible()
  await expect(page.getByLabel('Tin nhắn cho OmniKat')).toHaveValue(/Phân tích chi tiết SKU ET-NT-01/)
  await page.keyboard.press('Escape')

  // Edit planning config
  await page.getByRole('button', { name: /Tham số nhập hàng/i }).click()
  const planningDialog = page.getByRole('dialog', { name: 'Tham số nhập hàng', exact: true })
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const box = await planningDialog.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
    await expect(planningDialog.getByRole('button', { name: 'Lưu tham số', exact: true })).toBeVisible()
    await page.screenshot({ path: `artifacts/ai-planning-form-${width}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByLabel('Thời gian nhập hàng (ngày)').fill('5')
  await page.getByLabel('Lô nhập tối thiểu (MOQ)').fill('12')
  await page.getByRole('button', { name: /Lưu tham số/i }).click()
  await expect(page.getByText(/Đã lưu tham số\./i)).toBeVisible()
  await page.getByRole('button', { name: 'Đóng cửa sổ tham số' }).click()

  await expect(page.locator('main h1')).toHaveCount(1)
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/ai-workspace-${width}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  // Pre-sale margin guardrail check (Phase 2)
  await page.getByRole('tab', { name: /Lợi nhuận & Định giá Sale/ }).click()
  const marginGuide = page.getByText(/Sử dụng giá niêm yết đồng bộ trực tiếp/)
  await expect(marginGuide).toBeHidden()
  await page.getByText('Hướng dẫn', { exact: true }).click()
  await expect(marginGuide).toBeVisible()
  await page.getByText('Hướng dẫn', { exact: true }).click()
  await page.getByRole('button', { name: '-20%', exact: true }).click()
  await expect(page.getByText('Nguy cơ lỗ', { exact: true })).toBeVisible()
  await expect(page.getByText(/Phí Shopee: 10,0%/i)).toBeVisible()

  // Interactive What-If campaign simulator
  await page.getByRole('tab', { name: /Giả lập chiến dịch/ }).click()
  await page.getByRole('combobox', { name: 'Sàn chạy chiến dịch' }).click()
  await page.getByRole('option', { name: 'Shopee', exact: true }).click()
  await page.getByRole('combobox', { name: 'Phạm vi SKU' }).click()
  await page.getByRole('option', { name: 'ET-NT-01 · Túi tote Everyday', exact: true }).click()
  await page.getByLabel('Tăng nhu cầu (%)').fill('100')
  const simulationRequest = page.waitForRequest(request => request.url().includes('/advisor/what-if') && request.method() === 'POST')
  await page.getByRole('button', { name: /Chạy mô phỏng/i }).click()
  expect((await simulationRequest).postDataJSON()).toMatchObject({ platform: 'SHOPEE', skuId: 101, upliftPct: 100 })
  await expect(page.getByText('Hết hàng trong sale', { exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: '+24 sp', exact: true })).toBeVisible()
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const selector = page.getByRole('combobox', { name: 'Phạm vi SKU' })
    await selector.scrollIntoViewIfNeeded()
    const box = await selector.boundingBox()
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
    await page.screenshot({ path: `artifacts/ai-simulator-${width}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  // Open Gemini Chat modal and send first turn
  await page.getByRole('button', { name: /Chat với OmniKat/i }).click()
  const dialog = page.getByRole('dialog', { name: 'OmniKat', exact: true })
  await expect(dialog).toBeVisible()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const box = await dialog.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
    await page.screenshot({ path: `artifacts/ai-chat-welcome-${width}.png` })
  }
  await page.getByLabel('Tin nhắn cho OmniKat').fill('SKU nào cần nhập trước?')
  await page.getByRole('button', { name: 'Gửi tin nhắn' }).click()
  await expect(page.getByText('Bạn nên ưu tiên nhập 60 sp cho ET-NT-01 trước Ngày đôi 12.12.')).toBeVisible()
  await expect(page.getByText(/Phân tích 7 ngày · 1 sự kiện sắp tới/i)).toBeVisible()

  // Second turn triggers 503 AI_LLM_NOT_CONFIGURED -> graceful inline alert
  await page.getByLabel('Tin nhắn cho OmniKat').fill('Kiểm tra sức khỏe shop')
  await page.getByRole('button', { name: 'Gửi tin nhắn' }).click()
  await expect(page.getByText(/OmniKat hiện chưa sẵn sàng trên máy chủ/i)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Chat với OmniKat/i })).toBeFocused()
})
