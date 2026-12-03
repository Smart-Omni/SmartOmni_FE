import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})
import { openWorkspacePage } from './helpers/workspace-navigation'

const me = { id: 7, email: 'owner@example.test', full_name: 'Server Name', phone: '0901234567', avatar: '', role: 'ADMIN', status: 'ACTIVE', tenant_id: 42, subdomain: 'test-store', created_at: '2026-10-12T04:30:00Z', updated_at: '2026-11-13T08:32:00Z' }
const user = { ...me, id: 9, email: 'manager@example.test', full_name: 'Manager Name', role: 'MANAGER' }
const auth = role => ({ access_token: 'account-access', refresh_token: 'account-refresh', user_info: { ...me, role } })
const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const fail = (route, message, status = 400) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, message }) })

async function setup(page, handler = async () => false, role = 'ADMIN') {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    if (await handler(route, path)) return
    if (path === '/api/v1/auth/login') return ok(route, auth(role))
    if (path === '/api/v1/users/me') return ok(route, { ...me, role })
    if (path === '/api/v1/tenants') return ok(route, { content: [], totalPages: 0, totalElements: 0 })
    if (path === '/api/v1/marketplace-connections/shopee') return ok(route, null)
    throw new Error(`Unexpected API: ${route.request().method()} ${path}`)
  })
}
async function login(page) {
  await page.goto('/auth/login')
  await page.getByLabel('Email address', { exact: true }).fill(me.email)
  await page.getByLabel('Password', { exact: true }).fill('Initial@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/(merchant\/shops|customer\/profile|admin\/tenants)$/)
}

test('loads server profile and saves PUT/PATCH without replacing JWTs', async ({ page }) => {
  const calls = []
  let saved = me
  await setup(page, async (route, path) => {
    if (path === '/api/v1/users/me' && route.request().method() !== 'GET') {
      const body = route.request().postDataJSON()
      calls.push({ method: route.request().method(), body })
      saved = { ...saved, ...body }
      await ok(route, saved); return true
    }
    return false
  })
  await login(page)
  await openWorkspacePage(page, 'Settings', 'Your profile')
  await expect(page.getByRole('heading', { name: 'Server Name', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click()
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Server Name')
  await page.getByLabel('Full name', { exact: true }).fill('Updated Name')
  await page.getByRole('button', { name: 'Save profile', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Profile saved')
  await expect(page.getByRole('heading', { name: 'Updated Name', level: 1 })).toBeVisible()
  expect(calls[0]).toEqual({ method: 'PUT', body: { full_name: 'Updated Name', phone: '0901234567', avatar: '' } })
  await expect.poll(async () => JSON.parse(await page.evaluate(() => sessionStorage.getItem('smartomni.api-session.v1'))).account.name).toBe('Updated Name')
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click()
  await page.getByLabel('Phone', { exact: true }).fill('0999999999')
  await page.getByRole('button', { name: 'Save contact only', exact: true }).click()
  await expect.poll(() => calls.length).toBe(2)
  expect(calls[1]).toEqual({ method: 'PATCH', body: { phone: '0999999999', avatar: '' } })
  await expect(page.getByText('0999999999', { exact: true })).toBeVisible()
  expect(JSON.parse(await page.evaluate(() => sessionStorage.getItem('smartomni.api-session.v1'))).accessToken).toBe('account-access')
})

test('profile failure preserves edits and password mismatch never submits', async ({ page }) => {
  let changes = 0
  await setup(page, async (route, path) => {
    if (path === '/api/v1/users/me' && route.request().method() === 'PUT') { await fail(route, 'Profile rejected'); return true }
    if (path.endsWith('/change-password')) { changes++; await ok(route, null); return true }
    return false
  })
  await login(page); await page.goto('/merchant/profile')
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click()
  await page.getByLabel('Full name', { exact: true }).fill('Unsaved Name')
  await page.getByRole('button', { name: 'Save profile', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Profile rejected')
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Unsaved Name')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Change password', exact: true }).click()
  await page.getByLabel('Current password', { exact: true }).fill('Old@123')
  await page.getByLabel('New password', { exact: true }).fill('New@123')
  await page.getByLabel('Confirm new password', { exact: true }).fill('Other@123')
  await page.getByRole('dialog').getByRole('button', { name: 'Change password', exact: true }).click()
  await expect(page.getByText('Passwords do not match.', { exact: true })).toBeVisible()
  expect(changes).toBe(0)
})

test('change password uses snake_case fields and offers a new login', async ({ page }) => {
  let body
  await setup(page, async (route, path) => {
    if (path.endsWith('/change-password')) { body = route.request().postDataJSON(); await ok(route, null); return true }
    return false
  })
  await login(page); await page.goto('/merchant/profile')
  await page.getByRole('button', { name: 'Change password', exact: true }).click()
  await page.getByLabel('Current password', { exact: true }).fill('Old@123')
  await page.getByLabel('New password', { exact: true }).fill('New@123')
  await page.getByLabel('Confirm new password', { exact: true }).fill('New@123')
  await page.getByRole('dialog').getByRole('button', { name: 'Change password', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sign in again', exact: true })).toBeVisible()
  expect(body).toEqual({ current_password: 'Old@123', new_password: 'New@123', confirm_password: 'New@123' })
  await page.getByRole('button', { name: 'Sign in again', exact: true }).click()
  await expect(page).toHaveURL(/\/auth\/login$/)
  expect(await page.evaluate(() => sessionStorage.getItem('smartomni.api-session.v1'))).toBeNull()
})

test('Customer registration handles conflict and creates a real API session', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  let body, calls = 0
  await setup(page, async (route, path) => {
    if (path.endsWith('/register')) {
      calls++; body = route.request().postDataJSON()
      if (calls === 1) await fail(route, 'Email already exists', 409)
      else await ok(route, auth('CUSTOMER'))
      return true
    }
    return false
  }, 'CUSTOMER')
  await page.goto('/auth/register/customer?subdomain=test-store')
  await page.getByLabel('Full name', { exact: true }).fill('Customer Name')
  await page.getByLabel('Email address', { exact: true }).fill('customer@example.test')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Account security', exact: true })).toBeVisible()
  await expect(page.getByLabel('Store subdomain')).toHaveCount(0)
  await page.getByLabel('Password', { exact: true }).fill('Secret123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Secret123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  expect(calls).toBe(0)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Email already exists')
  await expect(page.getByText('Customer Name', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/customer\/profile$/)
  expect(body).toEqual({ full_name: 'Customer Name', email: 'customer@example.test', phone: '', subdomain: 'test-store', password: 'Secret123' })
  expect(await page.evaluate(() => JSON.stringify(sessionStorage) + JSON.stringify(localStorage))).not.toContain('Secret123')
  await expect(page.getByRole('link', { name: 'User accounts' })).toHaveCount(0)
})

test('Customer wizard validates steps, keeps drafts and applies the selected dial code', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.setViewportSize({ width: 375, height: 900 })
  const requests = []
  await setup(page, async (route, path) => {
    if (path === '/api/v1/auth/register') {
      requests.push(route.request().postDataJSON())
      await fail(route, 'Registration unavailable', 503)
      return true
    }
    return false
  })
  await page.goto('/auth/register/customer?subdomain=test-store')
  await page.getByLabel('Full name', { exact: true }).fill('Customer Name')
  await page.getByLabel('Email address', { exact: true }).fill('Customer@Example.test')
  await expect(page.getByRole('combobox', { name: 'Country code' })).toHaveText('+84')
  await page.getByRole('combobox', { name: 'Country code' }).click()
  await page.getByRole('option', { name: /Singapore/ }).click()
  await page.getByLabel('Phone (optional)', { exact: true }).fill('9123 4567')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Password', { exact: true }).fill('Secret123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Different123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.')
  await page.getByLabel('Confirm password', { exact: true }).fill('Secret123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByText('+6591234567', { exact: true })).toBeVisible()
  expect(requests).toHaveLength(0)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('Secret123')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Country code' })).toHaveText('+65')
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Customer Name')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Registration unavailable')
  expect(requests).toEqual([{ full_name: 'Customer Name', email: 'customer@example.test', phone: '+6591234567', subdomain: 'test-store', password: 'Secret123' }])
})

test('user list sends filters and reads snake_case pagination', async ({ page }) => {
  const queries = []
  await setup(page, async (route, path) => {
    if (path === '/api/v1/users') { queries.push(Object.fromEntries(new URL(route.request().url()).searchParams)); await ok(route, { content: [user], total_pages: 2, total_elements: 11 }); return true }
    return false
  })
  await login(page); await openWorkspacePage(page, 'Settings', 'User accounts')
  await expect(page.getByText('Page 1 of 2 · 11 users')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect.poll(() => queries.some(query => query.page === '1')).toBe(true)
  await page.getByLabel('Search users').fill('manager')
  await page.getByLabel('Status').selectOption('ACTIVE')
  await page.getByRole('combobox', { name: /^Role/ }).selectOption('MANAGER')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect.poll(() => queries.at(-1)).toMatchObject({ keyword: 'manager', status: 'ACTIVE', role: 'MANAGER', page: '0', size: '10', sortBy: 'createdAt', sortDir: 'desc' })
})

test('Tenant Admin can create, edit, change status and assign roles in Accounts', async ({ page }) => {
  const calls = []
  await setup(page, async (route, path) => {
    if (path === '/api/v1/users' && route.request().method() === 'GET') { await ok(route, { content: [user], total_pages: 1, total_elements: 1 }); return true }
    if (path.startsWith('/api/v1/users') && route.request().method() !== 'GET') { calls.push({ path, method: route.request().method(), body: route.request().postDataJSON() }); await ok(route, user); return true }
    return false
  }, 'TENANT_ADMIN')
  await login(page); await openWorkspacePage(page, 'Settings', 'User accounts')
  await page.getByRole('button', { name: 'Create user', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Email address').fill('new@example.test')
  await dialog.getByLabel('Initial password').fill('Start@123')
  await dialog.getByLabel('Full name').fill('New Tenant Admin')
  await dialog.getByLabel('Account role').selectOption('TENANT_ADMIN')
  await dialog.getByRole('button', { name: 'Confirm create user' }).click()
  await expect(dialog).toHaveCount(0)
  expect(calls[0]).toMatchObject({ path: '/api/v1/users', method: 'POST', body: { email: 'new@example.test', password: 'Start@123', full_name: 'New Tenant Admin', role: 'TENANT_ADMIN' } })
  await page.getByRole('button', { name: `Edit ${user.email}`, exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Full name').fill('Edited Manager')
  await dialog.getByRole('button', { name: 'Confirm edit user' }).click()
  await expect(dialog).toHaveCount(0)
  expect(calls[1]).toMatchObject({ path: '/api/v1/users/9', method: 'PUT', body: { full_name: 'Edited Manager' } })
  await page.getByRole('button', { name: `Disable ${user.email}`, exact: true }).click()
  expect(calls).toHaveLength(2)
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm disable user' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(calls[2]).toEqual({ path: '/api/v1/users/9/status', method: 'PATCH', body: { status: 'DISABLED' } })
  await page.getByRole('button', { name: `Assign role to ${user.email}`, exact: true }).click()
  await expect(page.getByRole('dialog').getByLabel('Account role').getByRole('option', { name: 'CUSTOMER', exact: true })).toHaveCount(0)
  await page.getByRole('dialog').getByLabel('Account role').selectOption('TENANT_ADMIN')
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm assign role' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(calls[3]).toEqual({ path: '/api/v1/users/9/roles', method: 'PUT', body: { roles: ['TENANT_ADMIN'] } })
})

for (const role of ['MANAGER', 'CUSTOMER', 'SUPER_ADMIN']) {
  test(`${role} cannot fetch user management by opening a URL`, async ({ page }) => {
    let requests = 0
    await setup(page, async (route, path) => { if (path === '/api/v1/users') { requests++; await fail(route, 'Forbidden', 403); return true } return false }, role)
    await login(page); await page.goto('/merchant/users')
    await expect(page.getByRole('heading', { name: 'User accounts', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'User accounts', exact: true })).toHaveCount(0)
    expect(requests).toBe(0)
  })
}

test('reset password sends confirmation and accepts six-character passwords', async ({ page }) => {
  let body
  await setup(page, async (route, path) => { if (path.endsWith('/reset-password')) { body = route.request().postDataJSON(); await ok(route, null); return true } return false })
  await page.goto('/auth/reset-password?token=reset-token')
  await page.getByLabel('New password', { exact: true }).fill('123456')
  await page.getByLabel('Confirm new password', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Update password', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Password updated')
  expect(body).toEqual({ token: 'reset-token', new_password: '123456', confirm_password: '123456' })
})

for (const width of [375, 1440]) {
  test(`account pages fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await setup(page, async (route, path) => { if (path === '/api/v1/users') { await ok(route, { content: [user], total_pages: 1, total_elements: 1 }); return true } return false })
    await login(page)
    for (const path of ['/merchant/profile', '/merchant/users']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: path.endsWith('profile') ? 'Personal information' : 'User accounts', exact: true, level: 2 })).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0)
      await page.screenshot({ path: `test-results/account-${path.endsWith('profile') ? 'profile' : 'users'}-${width}.png`, fullPage: true })
      if (path.endsWith('profile')) {
        await page.getByRole('button', { name: 'Edit profile', exact: true }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await expect.poll(() => page.getByRole('dialog').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true)
      }
    }
    await page.screenshot({ path: `test-results/account-users-${width}.png`, fullPage: true })
  })
}
