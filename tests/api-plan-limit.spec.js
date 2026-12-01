import { test, expect } from '@playwright/test'

const sourceMessage = 'Gói Free chỉ hỗ trợ kết nối tối đa 1 sàn TMĐT'
const englishMessage = 'The Free plan supports up to 1 marketplace connection.'

async function setup(page, status, body) {
  await page.addInitScript(() => {
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({
      accessToken: 'plan-access', refreshToken: 'plan-refresh',
      account: { id: 7, name: 'Plan Owner', role: 'TENANT_OWNER', backendRole: 'TENANT_ADMIN', roleLabel: 'Tenant Owner', tenantId: 42, source: 'api' },
    }))
  })
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.endsWith('/authorization')) return route.fulfill({ status, json: body })
    return route.fulfill({ json: { success: true, data: path.endsWith('/subscription/status') ? { isPro: false, planName: 'FREE' } : null } })
  })
}

for (const provider of ['shopee', 'tiktok-shop']) {
  test(`Free plan limit is English and keeps the signed-in session (${provider})`, async ({ page }) => {
    await setup(page, 403, { success: false, code: 'PLAN_LIMIT_REACHED', message: sourceMessage })
    await page.goto(`/merchant/shops?marketplace=${provider}`)
    await page.getByRole('button', { name: provider === 'shopee' ? 'Connect Shopee' : 'Connect TikTok Shop', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(englishMessage)
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('smartomni.api-session.v1')).accessToken)).toBe('plan-access')
  })
}

for (const response of [
  { status: 400, body: { success: false, code: 'PLAN_LIMIT_REACHED', message: `  ${sourceMessage}.  ` }, expected: englishMessage, code: 'PLAN_LIMIT_REACHED' },
  { status: 200, body: { success: false, errorCode: 'PLAN_LIMIT_REACHED', message: sourceMessage.normalize('NFD') }, expected: englishMessage, code: 'PLAN_LIMIT_REACHED' },
  { status: 403, body: { success: false, message: sourceMessage }, expected: englishMessage, code: undefined },
  { status: 403, body: { success: false, code: 'PLAN_LIMIT_REACHED', message: 'A different plan limit was reached.' }, expected: 'A different plan limit was reached.', code: 'PLAN_LIMIT_REACHED' },
  { status: 403, body: { success: false, code: 'ACCESS_DENIED', message: 'Bạn không có quyền thực hiện thao tác này.' }, expected: 'Bạn không có quyền thực hiện thao tác này.', code: 'ACCESS_DENIED' },
]) {
  test(`translation preserves error metadata and unrelated messages (${response.status}, ${response.code || 'no code'}, ${response.body.message})`, async ({ page }) => {
    await setup(page, response.status, response.body)
    await page.goto('/merchant/shops')
    const error = await page.evaluate(async () => {
      const { request } = await import('/src/services/api/client.js')
      try {
        await request('/api/v1/marketplace-connections/shopee/authorization', { method: 'POST' })
        return null
      } catch (rejected) {
        return { message: rejected.message, status: rejected.status, code: rejected.code }
      }
    })
    expect(error).toEqual({ message: response.expected, status: response.status, code: response.code })
  })
}
