import { test, expect } from '@playwright/test'

const shopee = '/api/v1/marketplace-connections/shopee'
const tiktok = '/api/v1/tiktok/products'
const run = (id, status, extra = {}) => ({ runId: id, status, startedAt: '2026-12-03T07:30:00Z', finishedAt: status === 'running' ? null : '2026-12-03T07:32:00Z', counters: { productsSeen: 42, productsCreated: 10, productsUpdated: 30, productsFailed: 2, productsSkipped: 0, skusCreated: 65, skusLinked: 63, skusUnmatched: 2, skusConflicted: 0 }, ...extra })
const reports = [run(105, 'completed_with_errors', { skuLimitReached: true, items: [{ externalProductId: 'item-1', externalSkuId: 'sku-1', outcome: 'UNMATCHED', message: 'Missing seller SKU' }], itemsOmitted: 2 }), run(104, 'completed', { counters: { productsSeen: 30, productsCreated: 0, productsUpdated: 30, productsFailed: 0, productsSkipped: 0, skusCreated: 0, skusLinked: 0, skusUnmatched: 0, skusConflicted: 0 } }), run(103, 'failed', { errorMessage: 'Channel unavailable' })]

async function setup(page, { mode = 'loaded', running = false, language = 'en', reauthorization = null, systemFailure = false, mixedDetails = false } = {}) {
  const writes = []
  const reads = []
  let currentMode = mode
  await page.addInitScript(lang => {
    localStorage.setItem('smartomni_lang', lang)
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'history-test', refreshToken: 'history-refresh', account: { id: 7, name: 'History Owner', role: 'TENANT_OWNER', backendRole: 'TENANT_ADMIN', tenantId: 42, tenantDomain: 'test-store', source: 'api' } }))
  }, language)
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const ok = data => route.fulfill({ json: { success: true, data } })
    if (request.method() !== 'GET') {
      writes.push(path)
      if (path.endsWith('/products/import')) return ok(run(106, 'completed'))
      if (path.endsWith('/warehouses/sync')) return ok({ warehouses: 2 })
      if (path.endsWith('/prices/sync')) return ok({ considered: 3, applied: 2, heldAnomaly: 1 })
      throw new Error('Unexpected write: ' + path)
    }
    reads.push(path)
    if (path.endsWith('/products/import-runs')) {
      if (currentMode === 'error') return route.fulfill({ status: 503, json: { success: false, message: 'History temporarily unavailable' } })
      if (currentMode === 'empty') return ok([])
      const history = reports.map(report => report.runId !== 103 ? report : systemFailure ? { ...report, errorMessage: 'httpStatus=0 code=null requestId=null transient=true', items: [{ externalProductId: null, externalSkuId: null, outcome: 'WAREHOUSE_SYNC_FAILED', message: 'httpStatus=0 code=null requestId=null transient=true' }, ...(mixedDetails ? reports[0].items : [])] } : reauthorization ? { ...report, errorMessage: `${reauthorization} connection needs reauthorization` } : report)
      return ok(path.startsWith(tiktok) && !reauthorization && !systemFailure ? [run(201, 'completed')] : running ? [run(107, 'running'), ...history] : history)
    }
    if (path.endsWith('/subscription/status')) return ok({ isPro: false, planName: 'FREE' })
    return ok([])
  })
  await page.goto('/merchant/manager/imports')
  return { writes, reads, setMode: mode => { currentMode = mode } }
}

test('history filters, provider switching and report dialog use one flat workspace', async ({ page }) => {
  await setup(page)
  const table = page.getByRole('table', { name: 'Import run history' })
  await expect(table.getByRole('row')).toHaveCount(4)
  await expect(page.locator('main h1')).toHaveCount(1)
  await page.getByRole('searchbox').fill('105')
  await expect(table.getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: 'View import run #105' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Missing seller SKU')
  await expect(dialog.getByRole('alert')).toContainText('plan SKU limit')
  await expect(dialog).toContainText('2')
  await expect(dialog).toHaveCSS('border-radius', '0px')
  await page.screenshot({ path: 'artifacts/import-history/dialog-desktop.png' })
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Clear search', exact: true }).click()
  await page.getByRole('combobox', { name: 'Import status filter' }).click()
  await page.getByRole('option', { name: 'Errors', exact: true }).click()
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table).toContainText('#103')
  await page.getByRole('combobox', { name: 'Marketplace' }).click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  await expect(page).toHaveURL(/marketplace=tiktok-shop/)
  await expect(table).toContainText('#201')
  await expect(page.getByRole('combobox', { name: 'Import status filter' })).toHaveText('All statuses')
})

test('Korean import history and report use meaningful labels without overflowing', async ({ page }) => {
  await setup(page, { language: 'ko' })
  const table = page.getByRole('table', { name: '상품 가져오기 기록' })
  await expect(table).toContainText('완료')
  await expect(table).toContainText('조회 30개 · 신규 0개 · 업데이트 30개')
  await expect(table).toContainText('신규 0개 · 연결 0개 · 미연결 0개')
  await page.getByRole('button', { name: '가져오기 #104 세부 정보', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: '가져오기 #104', exact: true })).toBeVisible()
  for (const label of ['시작 시간', '완료 시간', '조회한 상품', '신규 생성', '업데이트', 'SKU 연결']) {
    await expect(dialog.getByText(label, { exact: true })).toBeVisible()
  }
  await expect(dialog.getByText('보고된 상품 오류가 없습니다.', { exact: true })).toBeVisible()
  await expect(dialog).not.toContainText('을 읽다')
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 812 })
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/import-history/ko-report-${width}.png`, animations: 'disabled' })
  }
})

test('history action menu preserves import, warehouse and price endpoints for each provider', async ({ page }) => {
  const { writes } = await setup(page)
  await expect(page.getByRole('table')).toBeVisible()
  for (const [provider, base] of [['Shopee', shopee], ['TikTok Shop', tiktok]]) {
    await page.getByRole('combobox', { name: 'Marketplace' }).click()
    await page.getByRole('option', { name: provider, exact: true }).click()
    await expect(page.getByRole('table')).toBeVisible()
    for (const [label, suffix] of [[`Import ${provider} products`, '/products/import'], ['Sync warehouses', '/warehouses/sync'], ['Sync prices', '/prices/sync']]) {
      await page.getByRole('button', { name: 'Synchronize', exact: true }).click()
      await page.getByRole('menuitem', { name: label, exact: true }).click()
      await expect.poll(() => writes.at(-1)).toBe(base + suffix)
      if (suffix === '/products/import') {
        await expect(page.getByRole('dialog')).toBeVisible()
        await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      }
      await expect(page.getByRole('button', { name: 'Synchronize', exact: true })).toBeEnabled()
    }
  }
  expect(writes).toHaveLength(6)
})

test('history handles empty results, load failures and retry', async ({ page }) => {
  const state = await setup(page, { mode: 'empty' })
  await expect(page.getByText('No product imports yet.')).toBeVisible()
  state.setMode('error')
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('History temporarily unavailable')
  state.setMode('loaded')
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(4)
  await page.getByRole('searchbox').fill('no run found')
  await expect(page.getByText('No import runs match your filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click()
  await expect(page.getByRole('table')).toBeVisible()
})

test('running imports poll and lock duplicate synchronization', async ({ page }) => {
  await page.clock.install()
  const { reads } = await setup(page, { running: true })
  await expect(page.getByRole('button', { name: 'Working…', exact: true })).toBeDisabled()
  await expect(page.getByRole('table').locator('[data-status-tone="processing"]')).toHaveText('Running')
  const before = reads.filter(path => path.endsWith('/products/import-runs')).length
  await page.clock.runFor(5000)
  await expect.poll(() => reads.filter(path => path.endsWith('/products/import-runs')).length).toBeGreaterThan(before)
})

test('history fits desktop and mobile with square panels and rounded controls', async ({ page }) => {
  await setup(page, { language: 'vi' })
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.locator('section[aria-labelledby="import-history-title"]')).toHaveCSS('border-radius', '0px')
  await expect(page.getByRole('searchbox')).toHaveCSS('border-radius', '999px')
  await expect(page.getByRole('combobox', { name: 'Lọc trạng thái nhập' })).toHaveCSS('border-radius', '999px')
  for (const width of [1280, 1440, 375]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (width > 800) expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true)
    await page.screenshot({ path: `artifacts/import-history/vi-${width}.png`, fullPage: true })
  }
})

test('compact report balances results, focuses its title and distinguishes missing details from success', async ({ page }) => {
  await setup(page, { language: 'vi' })
  await page.getByRole('button', { name: 'Xem lần nhập #104', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Lần nhập #104', exact: true })).toBeFocused()
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).not.toBeFocused()
  await expect(dialog).toHaveCSS('width', '680px')
  await expect(dialog.getByText('30', { exact: true })).toHaveCount(2)
  await expect(dialog.getByText('Không có lỗi nào được ghi nhận.', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button')).toHaveCount(1)
  await page.screenshot({ path: 'artifacts/import-history/compact-report-desktop.png', animations: 'disabled' })
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(dialog).toHaveCSS('width', '343px')
  await expect.poll(async () => (await dialog.boundingBox()).x).toBeGreaterThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/import-history/compact-report-mobile.png', animations: 'disabled' })
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Xem lần nhập #103', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Channel unavailable')
  await expect(dialog.getByText('Báo cáo chưa có chi tiết kết quả từng mục.', { exact: true })).toHaveCount(0)
  await expect(dialog.getByText('Không có lỗi nào được ghi nhận.', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

for (const provider of ['Shopee', 'TikTok Shop']) {
  test(`reauthorization error offers the correct ${provider} connection without starting authorization`, async ({ page }) => {
    const { writes } = await setup(page, { reauthorization: provider, language: 'vi' })
    if (provider === 'TikTok Shop') {
      await page.getByRole('combobox', { name: 'Sàn TMĐT', exact: true }).click()
      await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
    }
    await page.getByRole('button', { name: 'Xem lần nhập #103', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const alert = dialog.getByRole('alert')
    await expect(alert).toHaveCSS('border-top-style', 'dashed')
    await expect(alert).toHaveCSS('border-left-style', 'dashed')
    await expect(alert.getByRole('heading', { name: `Cần cấp quyền lại cho ${provider}`, exact: true })).toBeVisible()
    await expect(alert).toContainText('Kết nối gian hàng cần được ủy quyền lại')
    await expect(dialog.getByText('Báo cáo chưa có chi tiết kết quả từng mục.', { exact: true })).toHaveCount(0)
    const link = alert.getByRole('link', { name: 'Kiểm tra kết nối gian hàng', exact: true })
    await expect(link).toHaveAttribute('href', provider === 'Shopee' ? '/merchant/shops' : '/merchant/shops?marketplace=tiktok-shop')
    await page.screenshot({ path: `artifacts/import-history/reauthorization-${provider === 'Shopee' ? 'shopee' : 'tiktok'}.png`, animations: 'disabled' })
    if (provider === 'Shopee') {
      await page.setViewportSize({ width: 375, height: 812 })
      await expect(dialog).toHaveCSS('width', '343px')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: 'artifacts/import-history/reauthorization-mobile.png', animations: 'disabled' })
    }
    await link.click()
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(provider === 'Shopee' ? /\/merchant\/shops$/ : /\/merchant\/shops\?marketplace=tiktok-shop$/)
    await expect(page.getByRole('combobox', { name: 'Sàn TMĐT', exact: true })).toHaveText(provider)
    expect(writes).toHaveLength(0)
  })
}

for (const mixedDetails of [false, true]) {
  test(`system failures are shown once while product details remain available (mixed=${mixedDetails})`, async ({ page }) => {
    await setup(page, { language: 'vi', systemFailure: true, mixedDetails })
    await page.getByRole('combobox', { name: 'Sàn TMĐT', exact: true }).click()
    await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
    await page.getByRole('button', { name: 'Xem lần nhập #103', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toHaveCount(1)
    await expect(dialog.getByRole('heading', { name: 'Chưa đồng bộ được kho hàng TikTok Shop', exact: true })).toBeVisible()
    await expect(dialog.getByText('httpStatus=0 code=null requestId=null transient=true', { exact: true })).not.toBeVisible()
    await expect(dialog.getByRole('table')).toHaveCount(mixedDetails ? 1 : 0)
    if (mixedDetails) {
      await expect(dialog.getByRole('table')).toContainText('item-1')
      await expect(dialog.getByRole('table')).not.toContainText('WAREHOUSE_SYNC_FAILED')
    } else {
      await page.screenshot({ path: 'artifacts/import-history/system-error-without-table.png', animations: 'disabled' })
    }
    await dialog.getByText('Chi tiết lỗi', { exact: true }).click()
    await expect(dialog.getByText('WAREHOUSE_SYNC_FAILED', { exact: true })).toBeVisible()
    await expect(dialog.getByText('httpStatus=0 code=null requestId=null transient=true', { exact: true })).toHaveCount(1)
    await expect(dialog.getByText('httpStatus=0 code=null requestId=null transient=true', { exact: true })).toBeVisible()
  })
}
