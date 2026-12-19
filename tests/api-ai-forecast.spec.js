import { test, expect } from '@playwright/test'

const ok = (route, data) => route.fulfill({
  contentType: 'application/json',
  body: JSON.stringify({ success: true, data }),
})

const ownerAuth = {
  access_token: 'owner-token',
  refresh_token: 'owner-refresh',
  user_info: {
    id: 7,
    email: 'owner@example.test',
    fullName: 'API Owner',
    role: 'TENANT_ADMIN',
    tenant_id: 42,
    subdomain: 'test-store',
  },
}

async function loginAsOwner(page, lang = 'vi') {
  await page.addInitScript(locale => {
    localStorage.setItem('smartomni_lang', location.pathname === '/auth/login' ? 'en' : locale)
  }, lang)
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops/)
}

async function setAdminSession(page) {
  await page.addInitScript(() => {
    localStorage.setItem('smartomni_lang', 'en')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({
      accessToken: 'admin-token',
      refreshToken: 'admin-refresh',
      account: {
        id: 1,
        role: 'SUPER_ADMIN',
        backendRole: 'SUPER_ADMIN',
        name: 'Platform Admin',
        email: 'admin@example.test',
        source: 'api',
      },
    }))
  })
}

const sampleProducts = [
  {
    skuId: 101,
    skuCode: 'TND-001-L',
    name: 'Áo thun Denim · L',
    basePrice: 250000,
    available: 20,
    onHand: 25,
    reserved: 5,
    unitsSold: 42,
    previousUnits: 35,
    shopeeUnits: 28,
    tiktokUnits: 14,
    baselineVelocity: 6.0,
    eventMultiplier: 1.0,
    effectiveVelocity: 5.0,
    coverDays: 4.0,
    leadTimeDays: 7,
    safetyStockDays: 3,
    safetyStockUnits: null,
    resolvedSafetyUnits: 15,
    moq: 10,
    costPrice: 120000,
    configSource: 'SYSTEM_DEFAULT',
    reorderPoint: 50,
    shortage: 30,
    suggestedReorderQty: 30,
    daysPastLeadTime: -3.0,
    trendPct: 20.0,
    appliedEventNames: [],
    forecastSource: 'ML_ACTIVE',
    forecastModelVersion: 'hgb-20261215',
    forecastLeadTimeDemand: 35,
  },
  {
    skuId: 102,
    skuCode: 'TND-NEW-S',
    name: 'Áo mới Cold-start · S',
    basePrice: 199000,
    available: 50,
    onHand: 50,
    reserved: 0,
    unitsSold: 7,
    previousUnits: 0,
    shopeeUnits: 7,
    tiktokUnits: 0,
    baselineVelocity: 1.0,
    eventMultiplier: 1.0,
    effectiveVelocity: 1.0,
    coverDays: 50.0,
    leadTimeDays: 7,
    safetyStockDays: 3,
    safetyStockUnits: null,
    resolvedSafetyUnits: 3,
    moq: 1,
    costPrice: 90000,
    configSource: 'SYSTEM_DEFAULT',
    reorderPoint: 10,
    shortage: 0,
    suggestedReorderQty: 0,
    daysPastLeadTime: 43.0,
    trendPct: null,
    appliedEventNames: [],
    forecastSource: 'FALLBACK_COLD_START_SKU',
    forecastModelVersion: null,
    forecastLeadTimeDemand: null,
  },
]

const sampleSnapshot = {
  id: 1,
  periodDays: 7,
  effectiveDays: 7,
  generatedAt: '2026-12-15T00:00:00Z',
  availableHistoryDays: 90,
  insufficientHistory: false,
  partialHistory: false,
  historyErrorCode: null,
  includeCalendarUplift: true,
  summary: {
    totalActiveSkus: 2,
    warningSkuCount: 1,
    urgentSkuCount: 1,
    totalSuggestedReorderUnits: 30,
    estimatedReorderCost: 3600000,
    unmappedOrderLines: 0,
    unmappedUnits: 0,
    upcomingEventCount: 0,
    mlCoveredSkuCount: 1,
    activeForecastModelVersion: 'hgb-20261215',
  },
  upcomingEvents: [],
  products: sampleProducts,
}

const sampleSummary = {
  hasActiveModel: true,
  stale: false,
  staleThresholdDays: 14,
  modelVersionId: 11,
  versionNumber: 'hgb-20261215',
  algorithm: 'HIST_GBDT_GLOBAL',
  status: 'ACTIVE',
  trainedAt: '2026-12-15T00:00:00Z',
  rmse: 1.42,
  mae: 0.95,
  wape: 18.5,
  accuracyPct: 81.5,
  baselineRmse: 2.15,
  baselineMae: 1.58,
  baselineWape: 28.9,
  rmseImprovementPct: 34.0,
  trainingRows: 5400,
  skuCount: 62,
  historyDays: 90,
  featureImportance: [
    { feature: 'rolling_mean_7', importance: 0.38 },
    { feature: 'lag_7', importance: 0.24 },
    { feature: 'is_double_day', importance: 0.19 },
  ],
  backtestSeries: [
    { date: '2026-12-01', actual: 38, predicted: 36.5, baseline: 30.0 },
    { date: '2026-12-02', actual: 42, predicted: 41.2, baseline: 30.0 },
    { date: '2026-12-03', actual: 55, predicted: 52.8, baseline: 30.0 },
  ],
  latestAttempt: null,
}

test('renders AI model quality card, backtest chart, retrain flow, SKU badges and drawer daily curve', async ({ page }) => {
  const requestedDays = []
  let runCount = 0

  await page.route('**/api/**', route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/auth/login') return ok(route, ownerAuth)
    if (path.endsWith('/subscription/status')) return ok(route, { isPro: true, planName: 'PRO' })
    if (path.endsWith('/snapshots/latest')) return ok(route, sampleSnapshot)
    if (path.endsWith('/snapshots')) return ok(route, sampleSnapshot)
    if (path.endsWith('/planning-configs')) return ok(route, { tenantDefault: { leadTimeDays: 7, safetyStockDays: 3, moq: 1 }, skuOverrides: [] })
    if (path.includes('/calendar/')) return ok(route, { events: [] })
    if (path.endsWith('/margin-check')) return ok(route, { items: [], lossRiskCount: 0, lowMarginCount: 0, missingCostCount: 0, shopeeFeeRatePct: 12, tiktokFeeRatePct: 12 })
    if (path === '/api/v1/ai/forecast/summary') return ok(route, sampleSummary)
    if (path === '/api/v1/ai/forecast/run') {
      runCount++
      return ok(route, runCount === 1
        ? { versionNumber: 'hgb-20261215-v2', status: 'ACTIVE', activated: true, rmse: 1.31, baselineRmse: 2.15 }
        : { versionNumber: 'hgb-20261215-v3', status: 'ROLLED_BACK', activated: false, rollbackReason: 'WORSE_THAN_ACTIVE', rmse: 1.85, baselineRmse: 2.15 })
    }
    if (path === '/api/v1/ai/forecast/101') {
      const days = Number(url.searchParams.get('days') || 30)
      requestedDays.push(days)
      const rows = Array.from({ length: Math.min(days, 14) }, (_, idx) => ({
        skuId: 101,
        forecastDate: `2026-12-${String(16 + idx).padStart(2, '0')}`,
        predictedQuantity: 5 + (idx % 3),
        recommendedReorderQty: 30,
      }))
      return ok(route, rows)
    }
    return ok(route, {})
  })

  await loginAsOwner(page, 'vi')
  await page.goto('/merchant/forecasts')

  const card = page.getByTestId('ai-forecast-quality-card')
  await expect(card).toBeVisible()
  await expect(card.getByText('hgb-20261215')).toBeVisible()
  await expect(card.getByText('81,5%')).toBeVisible()
  await expect(card.getByText('1.42')).toBeVisible()
  await expect(card.getByRole('img', { name: /Kiểm chứng 14 ngày gần nhất/i })).toBeVisible()
  await expect(card.getByText('TB bán 7 ngày gần nhất')).toBeVisible()

  // Per-SKU AI Forecast and Fallback tags
  await expect(page.getByRole('row', { name: /TND-001-L/i }).getByText('AI Forecast')).toBeVisible()
  await expect(page.getByRole('row', { name: /TND-NEW-S/i }).getByText('Fallback')).toBeVisible()

  // Trigger retrain -> ACTIVE, then retrain -> ROLLED_BACK
  await card.getByRole('button', { name: 'Huấn luyện mô hình AI' }).click()
  await expect(card.getByText(/Đã huấn luyện và kích hoạt mô hình hgb-20261215-v2/i)).toBeVisible()

  await card.getByRole('button', { name: 'Huấn luyện mô hình AI' }).click()
  await expect(card.getByText(/hgb-20261215-v3.*WORSE_THAN_ACTIVE/i)).toBeVisible()

  // Open SKU 101 drawer and verify daily forecast curve + horizon switch
  await page.getByRole('row', { name: /TND-001-L/i }).click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('img', { name: /Dự báo nhu cầu theo ngày/i })).toBeVisible()
  await expect(drawer.getByText('AI Forecast (hgb-20261215)')).toBeVisible()
  await expect(drawer.getByText('Nhu cầu AI trong 7 ngày chờ hàng')).toBeVisible()
  await expect(drawer.getByText('35 sp').first()).toBeVisible()

  await drawer.getByRole('button', { name: '60 ngày' }).click()
  await expect.poll(() => requestedDays.includes(60)).toBe(true)
})

test('gracefully displays fallback card when no active ML model exists', async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/auth/login') return ok(route, ownerAuth)
    if (path.endsWith('/subscription/status')) return ok(route, { isPro: true, planName: 'PRO' })
    if (path.endsWith('/snapshots/latest')) return ok(route, sampleSnapshot)
    if (path.endsWith('/planning-configs')) return ok(route, { tenantDefault: { leadTimeDays: 7, safetyStockDays: 3, moq: 1 }, skuOverrides: [] })
    if (path.includes('/calendar/')) return ok(route, { events: [] })
    if (path.endsWith('/margin-check')) return ok(route, { items: [], lossRiskCount: 0, lowMarginCount: 0, missingCostCount: 0, shopeeFeeRatePct: 12, tiktokFeeRatePct: 12 })
    if (path === '/api/v1/ai/forecast/summary') return ok(route, { hasActiveModel: false, stale: false, featureImportance: [], backtestSeries: [] })
    return ok(route, {})
  })

  await loginAsOwner(page, 'en')
  await page.goto('/merchant/forecasts')
  const card = page.getByTestId('ai-forecast-quality-card')
  await expect(card.getByText('Using deterministic velocity (Fallback)')).toBeVisible()
})

test('Super Admin AI Models table shows algorithm, baseline RMSE, MAE/WAPE and rollback reason', async ({ page }) => {
  await setAdminSession(page)
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/ai/models') {
      return ok(route, {
        content: [
          {
            id: 21,
            tenantId: 42,
            modelType: 'DEMAND_FORECASTING',
            versionNumber: 'hgb-20261215',
            algorithm: 'HIST_GBDT_GLOBAL',
            rmse: 1.42,
            baselineRmse: 2.15,
            mae: 0.95,
            wape: 18.5,
            rollbackReason: null,
            status: 'ACTIVE',
            trainedAt: '2026-12-15T00:00:00Z',
            createdAt: '2026-12-15T00:00:00Z',
          },
          {
            id: 22,
            tenantId: 42,
            modelType: 'DEMAND_FORECASTING',
            versionNumber: 'hgb-20261216',
            algorithm: 'HIST_GBDT_GLOBAL',
            rmse: 2.40,
            baselineRmse: 2.15,
            mae: 1.75,
            wape: 31.2,
            rollbackReason: 'WORSE_THAN_BASELINE',
            status: 'ROLLED_BACK',
            trainedAt: '2026-12-16T00:00:00Z',
            createdAt: '2026-12-16T00:00:00Z',
          },
        ],
        totalPages: 1,
        totalElements: 2,
      })
    }
    return ok(route, { content: [], totalPages: 0, totalElements: 0 })
  })

  await page.goto('/admin/ai-models')
  await expect(page.getByRole('columnheader', { name: 'Baseline RMSE' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'MAE / WAPE' })).toBeVisible()
  await expect(page.getByText('HIST_GBDT_GLOBAL').first()).toBeVisible()
  await expect(page.getByText('2.1500').first()).toBeVisible()
  await expect(page.getByText('0.95 / 18.5%')).toBeVisible()
  await expect(page.getByText('WORSE_THAN_BASELINE')).toBeVisible()
})
