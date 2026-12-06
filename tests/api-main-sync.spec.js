import { test, expect } from '@playwright/test'

const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const session = role => ({ access_token: 'sync-token', refresh_token: 'sync-refresh', user_info: { id: 7, email: 'sync@example.test', full_name: 'Sync User', role, status: 'ACTIVE', tenant_id: null, subdomain: null } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})

async function fillCustomer(page) {
  await page.getByLabel('Full name', { exact: true }).fill('Global Customer')
  await page.getByLabel('Email address', { exact: true }).fill('Sync@Example.test')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByLabel('Store subdomain')).toHaveCount(0)
  await page.getByLabel('Password', { exact: true }).fill('Secret123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Secret123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
}

test('global customer registration submits without a shop and keeps the wizard controls', async ({ page }) => {
  let body
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.endsWith('/auth/register')) {
      body = route.request().postDataJSON()
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Registration unavailable' }) })
    }
    return ok(route, null)
  })
  await page.goto('/auth/register/customer')
  await page.getByLabel('Email address', { exact: true }).focus()
  await expect(page.getByLabel('Email address', { exact: true })).toHaveCSS('outline-style', 'none')
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCSS('border-radius', '999px')
  await page.screenshot({ path: 'artifacts/main-sync-customer.png' })
  await fillCustomer(page)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Registration unavailable')
  expect(body).toEqual({ full_name: 'Global Customer', email: 'sync@example.test', phone: '', password: 'Secret123' })
})

test('existing customer follows sign-in with email and shop context intact', async ({ page }) => {
  await page.route('**/api/v1/auth/register', route => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ success: false, code: 'EMAIL_ALREADY_EXISTS', message: 'Original API message' }) }))
  await page.goto('/auth/register/customer?subdomain=test-store')
  await fillCustomer(page)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Original API message')
  await page.locator('form a[href*="account=customer"]').click()
  await expect(page).toHaveURL(/account=customer&subdomain=test-store/)
  await expect(page.getByLabel('Email address', { exact: true })).toHaveValue('sync@example.test')
  await expect(page.getByRole('link', { name: 'Create account', exact: true })).toHaveAttribute('href', '/auth/register/customer?subdomain=test-store')
})

test('manager self-registration uses the new API contract and opens invitations', async ({ page }) => {
  let body
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.endsWith('/auth/register')) {
      body = route.request().postDataJSON()
      return ok(route, session('MANAGER'))
    }
    return ok(route, [])
  })
  await page.goto('/auth/register/manager')
  await page.getByLabel('Full name', { exact: true }).fill('New Manager')
  await page.getByLabel('Email address', { exact: true }).fill('Manager@Example.test')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Password', { exact: true }).fill('Abc123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Abc123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  expect(body).toBeUndefined()
  await expect(page.getByRole('button', { name: 'Create account', exact: true })).toHaveCSS('border-radius', '999px')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/invitations$/)
  expect(body).toEqual({ full_name: 'New Manager', email: 'manager@example.test', password: 'Abc123', role: 'MANAGER' })
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain('Abc123')
})

test('shop host parsing rejects reserved or unrelated hosts and validates linked context', async ({ page }) => {
  await page.goto('/auth/login')
  expect(await page.evaluate(async () => {
    const { tenantSubdomainFromHost, linkedShopSubdomain } = await import('/src/services/api/host.js')
    return {
      shop: tenantSubdomainFromHost('test-store.lvh.me'),
      admin: tenantSubdomainFromHost('admin.smartomni.vn'),
      unrelated: tenantSubdomainFromHost('test-store.example.com'),
      linked: linkedShopSubdomain(new URLSearchParams('subdomain=TEST-STORE')),
      invalid: linkedShopSubdomain(new URLSearchParams('subdomain=bad.slug')),
    }
  })).toEqual({ shop: 'test-store', admin: null, unrelated: null, linked: 'test-store', invalid: null })
})

test('revoked session keeps the API error and does not attempt a refresh', async ({ page }) => {
  let refreshes = 0
  await page.route('**/api/**', route => {
    if (!new URL(route.request().url()).pathname.startsWith('/api/')) return route.continue()
    if (route.request().url().endsWith('/auth/refresh')) { refreshes++; return ok(route, session('CUSTOMER')) }
    return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, code: 'TENANT_MISMATCH', message: 'Original tenant mismatch' }) })
  })
  await page.goto('/auth/login')
  expect(await page.evaluate(async data => {
    const { saveApiSession, readApiSession } = await import('/src/services/api/session.js')
    const { request } = await import('/src/services/api/client.js')
    saveApiSession(data)
    try { await request('/api/v1/users/me') } catch (error) {
      return { code: error.code, message: error.message, session: readApiSession() }
    }
  }, session('CUSTOMER'))).toEqual({ code: 'TENANT_MISMATCH', message: 'Original tenant mismatch', session: null })
  expect(refreshes).toBe(0)
})
