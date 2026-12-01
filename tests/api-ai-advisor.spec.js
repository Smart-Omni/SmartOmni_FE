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

async function loginAsOwner(page) {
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
        avgPlatformFeeRatePct: 10.0,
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
        avgPlatformFeeRatePct: 10.0,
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
  await expect(page.getByText('Túi tote Everyday có thể cạn trước thời gian nhập hàng.')).toBeVisible()
  await expect(page.getByText(/1 sự kiện sắp diễn ra trong chu kỳ nhập hàng/i)).toBeVisible()
  await expect(page.getByText(/3 sản phẩm.*chưa đối chiếu với SKU SmartOmni/i)).toBeVisible()

  // Edit planning config
  await page.getByRole('button', { name: /Tham số nhập hàng/i }).click()
  await page.getByLabel('Thời gian nhập hàng (ngày)').fill('5')
  await page.getByLabel('Lô nhập tối thiểu (MOQ)').fill('12')
  await page.getByRole('button', { name: /Lưu tham số/i }).click()
  await expect(page.getByText(/Đã lưu tham số nhập hàng/i)).toBeVisible()
  await page.getByRole('button', { name: 'Đóng cửa sổ tham số' }).click()

  // Pre-sale margin guardrail check (Phase 2)
  await page.getByLabel('Mức giảm giá dự kiến (%)').fill('25')
  await page.getByRole('button', { name: /Kiểm tra biên lợi nhuận/i }).click()
  await expect(page.getByText('Nguy cơ lỗ', { exact: true })).toBeVisible()
  await expect(page.getByText(/Phí sàn ước tính 10,0%/i)).toBeVisible()

  // Interactive What-If campaign simulator
  await page.getByLabel('Mức tăng nhu cầu giả định (%)').fill('100')
  await page.getByRole('button', { name: /Chạy giả lập What-If/i }).click()
  await expect(page.getByText('Hết hàng trong sale', { exact: true })).toBeVisible()
  await expect(page.getByText(/Cần nhập thêm 24 sp/i)).toBeVisible()

  // Open Gemini Chat modal and send first turn
  await page.getByRole('button', { name: /Chat với AI Advisor/i }).click()
  await page.getByLabel('Tin nhắn cho AI Advisor').fill('SKU nào cần nhập trước?')
  await page.getByRole('button', { name: 'Gửi tin nhắn' }).click()
  await expect(page.getByText('Bạn nên ưu tiên nhập 60 sp cho ET-NT-01 trước Ngày đôi 12.12.')).toBeVisible()
  await expect(page.getByText(/Snapshot 7 ngày · 1 sự kiện sắp tới/i)).toBeVisible()

  // Second turn triggers 503 AI_LLM_NOT_CONFIGURED -> graceful inline alert
  await page.getByLabel('Tin nhắn cho AI Advisor').fill('Kiểm tra sức khỏe shop')
  await page.getByRole('button', { name: 'Gửi tin nhắn' }).click()
  await expect(page.getByText(/chưa được cấu hình GEMINI_API_KEY/i)).toBeVisible()
})
