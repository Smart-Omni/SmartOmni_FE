import { test, expect } from '@playwright/test'
import jsQR from 'jsqr'
import { urlToQrDataUrl } from '../src/shared/lib/qr-code.js'

const initialProfile = { id: 7, full_name: 'Alex Nguyen', email: 'alex@example.test', phone: '0901234567', status: 'ACTIVE', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }
const storefront = { storeName: 'Everyday Studio', supportPhone: '0907654321', address: '123 Nguyen Hue', primaryColor: '#234738', logoUrl: '', bannerUrl: '' }
async function setup(page, role = 'TENANT_OWNER') {
  const account = { id: 7, role, backendRole: role === 'TENANT_OWNER' ? 'TENANT_ADMIN' : role === 'TENANT_MANAGER' ? 'MANAGER' : role, name: 'Alex Nguyen', email: 'alex@example.test', tenantId: 42, tenantName: 'Everyday Studio', tenantDomain: 'everyday-studio', source: 'api' }
  await page.addInitScript(account => {
    localStorage.setItem('smartomni_lang', 'en')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'access', refreshToken: 'refresh', account }))
  }, account)
  const calls = []
  let profile = { ...initialProfile }
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const method = route.request().method()
    calls.push({ path, method, body: route.request().postDataJSON() })
    let data = []
    if (path === '/api/v1/users/me') {
      if (method !== 'GET') profile = { ...profile, ...route.request().postDataJSON() }
      data = profile
    }
    if (path === '/api/v1/tenants/me') data = { companyName: 'Everyday Studio', subdomain: 'everyday-studio', storefront }
    if (path === '/api/v1/tenants/storefront') data = { storefront: route.request().postDataJSON() }
    if (path.endsWith('/subscription/status')) data = { isPro: false, planName: 'FREE' }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
  })
  return calls
}

test('tenant admin uses one fixed settings workspace, updates profile and store through existing APIs', async ({ page }) => {
  const calls = await setup(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/merchant/profile')
  await expect(page.getByRole('heading', { level: 1, name: 'Profile & store' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Profile & store', exact: true })).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Your profile', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Store settings', exact: true })).toHaveCount(0)
  await page.getByLabel('Full name', { exact: true }).fill('Alex Updated')
  await page.getByRole('button', { name: 'Save profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Alex Updated', exact: true })).toBeVisible()
  expect(calls.find(call => call.path === '/api/v1/users/me' && call.method === 'PUT').body.full_name).toBe('Alex Updated')
  const passwordSection = page.locator('details').filter({ hasText: 'Change password' })
  await passwordSection.locator('summary').click()
  await expect(page.getByLabel('Current password', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await passwordSection.locator('summary').click()
  await expect(page.getByLabel('Current password', { exact: true })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Store', exact: true }).click()
  await expect(page).toHaveURL(/tab=store/)
  const storePreview = page.getByRole('complementary', { name: 'Preview storefront', exact: true })
  await expect(storePreview.getByRole('heading', { name: 'Everyday Studio', exact: true })).toBeVisible()
  await expect(page.getByLabel('Store name', { exact: true })).toHaveCSS('border-top-width', '0px')
  await expect(page.getByLabel('Store name', { exact: true })).toHaveCSS('border-bottom-width', '1px')
  await expect(page.getByLabel('Store name', { exact: true })).toHaveCSS('border-radius', '0px')
  await page.getByLabel('Store name', { exact: true }).fill('New Studio')
  await expect(storePreview.getByRole('heading', { name: 'New Studio', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await expect(page.getByLabel('Store name', { exact: true })).toHaveValue('Everyday Studio')
  await expect(storePreview.getByRole('heading', { name: 'Everyday Studio', exact: true })).toBeVisible()
  await page.getByLabel('Store name', { exact: true }).fill('New Studio')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Store information saved' })).toBeVisible()
  expect(calls.find(call => call.path === '/api/v1/tenants/storefront').body).toEqual({ ...storefront, storeName: 'New Studio' })
  for (const size of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(size)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
    await page.screenshot({ path: `artifacts/account-settings-store-${size.width}.png`, fullPage: true })
    if (size.width < 600) {
      await page.getByRole('button', { name: 'Save changes', exact: true }).scrollIntoViewIfNeeded()
      await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeInViewport()
    }
    const tabs = page.getByRole('tab')
    expect(await tabs.first().evaluate(node => getComputedStyle(node).borderRadius)).toBe('0px')
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('tab', { name: 'Personal profile' }).click()
  await expect(page.getByRole('heading', { name: 'Alex Updated', exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/account-settings-profile-1440.png', fullPage: true })
  await page.setViewportSize({ width: 1366, height: 768 })
  expect(await page.getByRole('tabpanel').evaluate(node => node.scrollHeight <= node.clientHeight)).toBe(true)
  await expect(page.getByText('Member since', { exact: true })).toBeVisible()
  await expect(page.getByText('Profile updated', { exact: true })).toBeVisible()
  await expect(page.locator('details').filter({ hasText: 'Account overview' })).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Save profile', exact: true }).scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
  await page.screenshot({ path: 'artifacts/account-settings-profile-375.png', fullPage: true })
})

test('view store preserves the tenant session and returns to the store editor', async ({ page, baseURL }) => {
  await setup(page)
  await page.route('**/api/v1/tenants/public/by-subdomain/everyday-studio', route => route.fulfill({ json: { success: true, data: { ...storefront, subdomain: 'everyday-studio', status: 'ACTIVE' } } }))
  await page.route('**/api/v1/products/public/by-subdomain/everyday-studio?*', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({ json: { success: true, data: { content: [], totalElements: 0, last: true } } })
  })
  await page.goto('/merchant/profile?tab=store')
  await page.getByRole('link', { name: 'View store', exact: true }).click()
  await expect(page).toHaveURL(`${baseURL}/merchant/store-preview/everyday-studio`)
  await expect(page.getByRole('heading', { name: 'Everyday Studio', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'This store has no products on sale yet.', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Back to store settings', exact: true }).click()
  await expect(page).toHaveURL(`${baseURL}/merchant/profile?tab=store`)
  await expect(page.getByLabel('Store name', { exact: true })).toHaveValue('Everyday Studio')
})

test('store brand summary copies its website while keeping the existing editor', async ({ page, context, baseURL }) => {
  const calls = await setup(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
  await page.goto('/merchant/profile?tab=store')
  const preview = page.getByRole('complementary', { name: 'Preview storefront', exact: true })
  await expect(preview.getByText('#234738', { exact: true }).locator('span')).toHaveCSS('border-radius', '50%')
  const link = preview.getByRole('link', { name: 'View store', exact: true })
  const website = `http://everyday-studio.localhost:${new URL(baseURL).port}/`
  await expect(link).toHaveAttribute('href', '/merchant/store-preview/everyday-studio')
  await expect(link).toHaveText('View store')
  await expect(link).not.toHaveAttribute('data-slot', 'button')
  await expect(link).toHaveCSS('border-top-width', '0px')
  const qr = preview.getByRole('img', { name: 'QR code to open the store', exact: true })
  await expect(qr).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect.poll(() => qr.evaluate(node => node.complete && node.naturalWidth > 0)).toBe(true)
  const bitmap = await qr.evaluate(node => {
    const canvas = document.createElement('canvas')
    canvas.width = node.naturalWidth; canvas.height = node.naturalHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(node, 0, 0)
    return { pixels: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data), width: canvas.width, height: canvas.height }
  })
  expect(jsQR(Uint8ClampedArray.from(bitmap.pixels), bitmap.width, bitmap.height)?.data).toBe(website)
  const qrBox = await qr.boundingBox()
  const buttonBox = await link.boundingBox()
  expect(qrBox.y + qrBox.height).toBeLessThanOrEqual(buttonBox.y)
  const addressBox = await preview.getByText('123 Nguyen Hue', { exact: true }).boundingBox()
  const headingBox = await preview.getByRole('heading', { name: 'Brand identity', exact: true }).boundingBox()
  expect(Math.abs(qrBox.y - headingBox.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(qrBox.x - addressBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(buttonBox.x - headingBox.x)).toBeLessThanOrEqual(1)
  await preview.getByRole('button', { name: 'Copy website address', exact: true }).click()
  await expect(preview.getByRole('status')).toHaveText('Website address copied.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(website)
  await expect(page.getByRole('group', { name: 'Primary color', exact: true }).locator('output')).toHaveText('#234738')
  await expect(page.getByLabel('Logo URL', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Choose a custom color', { exact: true })).toHaveAttribute('type', 'color')
  expect(calls.some(call => call.path === '/api/v1/tenants/storefront')).toBe(false)
})

test('brand color palette and custom picker update the preview and save through the existing API', async ({ page }) => {
  const calls = await setup(page)
  await page.goto('/merchant/profile?tab=store')
  const preview = page.getByRole('complementary', { name: 'Preview storefront', exact: true })
  const palette = page.getByRole('group', { name: 'Primary color', exact: true })
  await palette.getByRole('button', { name: 'Select color #2563eb', exact: true }).click()
  await expect(preview.getByText('#2563eb', { exact: true })).toBeVisible()
  await expect(palette.getByRole('button', { name: 'Select color #2563eb', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await palette.getByLabel('Choose a custom color', { exact: true }).fill('#abcdef')
  await expect(preview.getByText('#abcdef', { exact: true })).toBeVisible()
  await expect(palette.locator('output')).toHaveText('#abcdef')
  expect(calls.some(call => call.path === '/api/v1/tenants/storefront')).toBe(false)
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Store information saved' })).toBeVisible()
  expect(calls.find(call => call.path === '/api/v1/tenants/storefront').body).toEqual({ ...storefront, primaryColor: '#abcdef' })
  await palette.getByRole('button', { name: 'Select color #ea580c', exact: true }).click()
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await expect(palette.locator('output')).toHaveText('#abcdef')
})

test('store save notice is centered, follows language changes, closes and automatically disappears', async ({ page }) => {
  await setup(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/merchant/profile?tab=store')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  const englishNotice = page.getByRole('status').filter({ hasText: 'Store information saved.' })
  await expect(englishNotice).toBeVisible()
  const box = await englishNotice.boundingBox()
  expect(Math.abs(box.x + box.width / 2 - 720)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'artifacts/store-save-notice-centered.png' })
  const changeLanguage = async name => {
    await page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語', exact: true }).click()
    await page.getByRole('option', { name, exact: true }).click()
  }
  await changeLanguage('한국어')
  await expect(page.getByRole('status').filter({ hasText: '스토어 정보를 저장했습니다.' })).toBeVisible()
  await changeLanguage('日本語')
  await expect(page.getByRole('status').filter({ hasText: 'ストア情報を保存しました。' })).toBeVisible()
  await changeLanguage('Tiếng Việt')
  const notice = page.getByRole('status').filter({ hasText: 'Đã lưu thông tin cửa hàng.' })
  await expect(notice).toBeVisible()
  await notice.getByRole('button', { name: 'Đóng', exact: true }).click()
  await expect(notice).toHaveCount(0)
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  await expect(notice).toBeVisible()
  await expect(notice).toHaveCount(0, { timeout: 6000 })
})

test('store save errors show a centered error notice without claiming success', async ({ page }) => {
  await setup(page)
  await page.route('**/api/v1/tenants/storefront', route => route.fulfill({ status: 500, json: { success: false, message: 'Store service temporarily unavailable.' } }))
  await page.goto('/merchant/profile?tab=store')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  const notice = page.getByRole('alert').filter({ hasText: 'Store service temporarily unavailable.' })
  await expect(notice).toBeVisible()
  await expect(page.getByText('Store information saved.', { exact: true })).toHaveCount(0)
  await notice.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(notice).toHaveCount(0)
})

test('website QR helper rejects invalid or non-web addresses', async () => {
  for (const address of ['not a URL', 'javascript:alert(1)', 'data:text/plain,hello', 'file:///tmp/store']) {
    await expect(urlToQrDataUrl(address)).rejects.toThrow()
  }
})

test('inline password change validates confirmation and only submits the password API', async ({ page }) => {
  const calls = await setup(page)
  await page.goto('/merchant/profile')
  const section = page.locator('details').filter({ hasText: 'Change password' })
  await section.locator('summary').click()
  await page.getByLabel('Current password', { exact: true }).fill('Current@123')
  await page.getByLabel('New password', { exact: true }).fill('Updated@123')
  await page.getByLabel('Confirm new password', { exact: true }).fill('Mismatch@123')
  await section.locator('form').getByRole('button', { name: 'Change password', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Passwords do not match.')
  expect(calls.some(call => call.path === '/api/v1/auth/change-password')).toBe(false)
  await page.getByLabel('Confirm new password', { exact: true }).fill('Updated@123')
  await page.screenshot({ path: 'artifacts/account-settings-password-expanded.png', fullPage: true })
  await section.locator('form').getByRole('button', { name: 'Change password', exact: true }).click()
  await expect(section.getByRole('button', { name: 'Sign in again' })).toBeVisible()
  expect(calls.filter(call => call.path === '/api/v1/auth/change-password' && call.method === 'POST')).toHaveLength(1)
  expect(calls.filter(call => call.path === '/api/v1/users/me' && call.method !== 'GET')).toHaveLength(0)
  await section.getByRole('button', { name: 'Sign in again' }).click()
  await expect(page).toHaveURL(/\/auth\/login/)
  expect(await page.evaluate(() => sessionStorage.getItem('smartomni.api-session.v1'))).toBeNull()
})

test('legacy store settings URL opens merged store tab and manager cannot request or mutate store settings', async ({ page }) => {
  const calls = await setup(page, 'TENANT_MANAGER')
  await page.goto('/merchant/settings/profile')
  await expect(page).toHaveURL(/\/merchant\/profile\?tab=store$/)
  await expect(page.getByText('Only the tenant Owner can edit storefront settings.')).toBeVisible()
  expect(calls.some(call => ['/api/v1/tenants/me', '/api/v1/tenants/storefront'].includes(call.path))).toBe(false)
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Personal profile' }).click()
  await expect(page.getByRole('textbox', { name: 'Full name', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save profile', exact: true })).toBeVisible()
  await expect(page.locator('summary').filter({ hasText: 'Change password' })).toBeVisible()
})

for (const [role, route] of [['SUPER_ADMIN', '/admin/profile'], ['CUSTOMER', '/customer/profile']]) {
  test(`${role} uses the shared inline profile design`, async ({ page }) => {
    await setup(page, role)
    await page.goto(route)
    await expect(page.getByRole('heading', { name: 'Alex Nguyen', exact: true })).toBeVisible()
    await expect(page.getByLabel('Full name', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save profile', exact: true })).toBeVisible()
    const password = page.locator('details').filter({ hasText: 'Change password' })
    await password.locator('summary').click()
    await expect(page.getByLabel('Current password', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByLabel('Full name', { exact: true })).toHaveCSS('border-radius', '0px')
    await expect(page.getByRole('tab', { name: 'Store', exact: true })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Profile & store' })).toHaveCount(0)
  })
}


test('customer uses the shared sidebar on desktop and mobile without merchant subscription requests', async ({ page }) => {
  const calls = await setup(page, 'CUSTOMER')
  await page.goto('/customer/profile')
  const sidebar = page.getByRole('complementary')
  await expect(sidebar.getByRole('link', { name: 'Your profile', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(sidebar.getByRole('link', { name: 'Membership & rewards', exact: true })).toBeVisible()
  await expect(sidebar.getByRole('navigation').getByRole('link')).toHaveCount(2)
  await expect(sidebar.getByRole('link', { name: 'Your profile', exact: true })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await sidebar.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(sidebar.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
  await sidebar.getByRole('button', { name: 'Expand sidebar', exact: true }).click()
  await expect(sidebar.getByRole('link', { name: 'Your profile', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(sidebar.getByRole('link', { name: 'Your profile', exact: true })).toBeHidden()
  await sidebar.getByRole('button', { name: 'Workspace menu', exact: true }).click()
  await expect(sidebar.getByRole('link', { name: 'Your profile', exact: true })).toBeVisible()
  await sidebar.getByRole('link', { name: 'Your profile', exact: true }).click()
  await expect(sidebar.getByRole('link', { name: 'Your profile', exact: true })).toBeHidden()
  expect(calls.filter(call => call.path.includes('/subscription/'))).toEqual([])
})
