import { test, expect } from '@playwright/test'

const shopee = '/api/v1/marketplace-connections/shopee'
for (const [path, endpoint, name] of [
  ['/merchant/manager/orders', shopee + '/orders/page', 'Shopee'],
  ['/merchant/manager/returns?source=tiktok', '/api/v1/tiktok/returns', 'TikTok Shop'],
  ['/merchant/manager/imports', shopee + '/products/import-runs', 'Shopee'],
  ['/merchant/manager/returns', shopee + '/returns/enriched', 'Shopee'],
  ['/merchant/manager/shopee-vouchers', shopee + '/vouchers', 'Shopee'],
  ['/merchant/manager/tiktok-vouchers', '/api/v1/tiktok/vouchers', 'TikTok Shop'],
]) {
  test(`consistent disconnected notice: ${path}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('smartomni_lang', 'vi')
      sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'test', refreshToken: 'test', account: { id: 7, role: 'TENANT_OWNER', backendRole: 'TENANT_ADMIN', tenantId: 42, name: 'Owner' } }))
    })
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url()).pathname
      if (!url.startsWith('/api/')) return route.continue()
      if (url === endpoint) return route.fulfill({ status: 409, json: { success: false, code: name === 'Shopee' ? 'SHOPEE_NOT_CONNECTED' : 'TIKTOK_NOT_CONNECTED', message: name + ' is not connected' } })
      return route.fulfill({ json: { success: true, data: url.endsWith('/subscription/status') ? { isPro: false } : [] } })
    })
    await page.goto(path)
    const state = page.locator('[data-workspace-state="connection"]')
    await expect(state.getByRole('heading')).toHaveText('Chưa kết nối gian hàng ' + name)
    await expect(state).not.toContainText('is not connected')
    const connect = state.getByRole('link', { name: 'Kết nối ' + name, exact: true })
    await expect(connect).toHaveAttribute('href', '/merchant/shops?marketplace=' + (name === 'Shopee' ? 'shopee' : 'tiktok-shop'))
    await expect(connect).toHaveCSS('border-radius', '999px')
    await expect(state.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
    if (path === '/merchant/manager/orders') {
      const frame = await state.locator('..').boundingBox()
      const footer = await state.locator('..').locator('footer').boundingBox()
      expect(Math.abs(frame.y + frame.height - footer.y - footer.height)).toBeLessThan(3)
      await page.screenshot({ path: 'artifacts/workspace-notice-orders.png', fullPage: true })
    }
    await page.setViewportSize({ width: 375, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}


for (const status of [500, 409]) {
  test(`load failure ${status} offers retry instead of a connection action`, async ({ page }) => {
    let requests = 0
    await page.addInitScript(() => {
      localStorage.setItem('smartomni_lang', 'vi')
      sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'test', refreshToken: 'test', account: { id: 7, role: 'TENANT_OWNER', tenantId: 42 } }))
    })
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname
      if (!path.startsWith('/api/')) return route.continue()
      if (path === shopee + '/vouchers') {
        requests++
        return route.fulfill({ status, json: { success: false, code: status === 409 ? 'SYNC_IN_PROGRESS' : 'INTERNAL_SERVER_ERROR', message: 'Internal request failure' } })
      }
      return route.fulfill({ json: { success: true, data: { isPro: false } } })
    })
    await page.goto('/merchant/manager/shopee-vouchers')
    const error = page.locator('[data-workspace-state="error"]')
    await expect(error.getByRole('heading')).toHaveText('Không thể tải dữ liệu')
    await expect(error).not.toContainText('Internal request failure')
    await error.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await expect.poll(() => requests).toBeGreaterThan(1)
    await expect(error.getByRole('link')).toHaveCount(0)
  })
}
