import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})

const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const fail = (route, status, message) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, message }) })
async function fillOwner(page) {
  await page.getByLabel('Full name', { exact: true }).fill('New Owner')
  await page.getByLabel('Email address', { exact: true }).fill('owner-new@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Owner@123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Owner@123')
}
async function fillStore(page) {
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Store name', { exact: true }).fill('New Store')
  await page.getByLabel('Store subdomain', { exact: true }).fill('new-store')
}
async function review(page) {
  await fillOwner(page)
  await fillStore(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
}
async function setup(page, handler) {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    expect(route.request().headers().authorization).toBeUndefined()
    await handler(route, path)
  })
}

test('guest registers Owner and subdomain then hands off the new email to sign-in', async ({ page }) => {
  const creates = [], logins = []
  await setup(page, async (route, path) => {
    if (path.endsWith('/check-subdomain')) { await ok(route, { available: true }); return }
    if (path === '/api/v1/tenants/onboarding' && route.request().method() === 'POST') { creates.push(route.request().postDataJSON()); await ok(route, { id: 51, subdomain: 'new-store', tenantUrl: 'https://new-store.smartomni.vn', adminUserId: 8 }); return }
    if (path.endsWith('/login')) { logins.push(route.request().postDataJSON()); await fail(route, 401, 'Sign-in validation test'); return }
    throw new Error(`Unexpected API: ${path}`)
  })
  await page.goto('/auth/register')
  await page.getByRole('button', { name: 'Select Owner', exact: true }).click()
  await page.getByRole('link', { name: 'Continue as Owner', exact: true }).click()
  await expect(page).toHaveURL(/\/auth\/register\/owner$/)
  await review(page)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your store is ready.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open store website' })).toHaveAttribute('href', 'https://new-store.smartomni.vn/')
  expect(creates).toEqual([{ companyName: 'New Store', subdomain: 'new-store', admin_email: 'owner-new@example.test', admin_full_name: 'New Owner', admin_password: 'Owner@123', plan_type: 'FREE' }])
  expect(await page.evaluate(() => JSON.stringify(sessionStorage) + JSON.stringify(localStorage) + JSON.stringify(history.state))).not.toContain('Owner@123')
  expect(await page.evaluate(() => sessionStorage.getItem('smartomni.api-session.v1'))).toBeNull()
  const signIn = page.getByRole('link', { name: 'Continue to sign in', exact: true })
  await expect(signIn).toHaveCSS('color', 'rgb(255, 255, 255)')
  await signIn.hover()
  await expect(signIn).toHaveCSS('color', 'rgb(255, 255, 255)')
  await signIn.click()
  await expect(page.getByLabel('Email address', { exact: true })).toHaveValue('owner-new@example.test')
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await page.getByLabel('Password', { exact: true }).fill('Owner@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Sign-in validation test')).toBeVisible()
  expect(logins).toEqual([{ email: 'owner-new@example.test', password: 'Owner@123' }])
})

test('automatically checks the latest subdomain and rechecks it before creating the store', async ({ page }) => {
  const checks = [], creates = []
  let release
  await setup(page, async (route, path) => {
    if (path.endsWith('/check-subdomain')) {
      const value = new URL(route.request().url()).searchParams.get('subdomain')
      checks.push(value)
      if (value === 'new-store') await new Promise(resolve => { release = resolve })
      await ok(route, { available: value !== 'taken-store', message: 'Tên miền đã được sử dụng' }).catch(error => {
        if (value !== 'new-store') throw error
      })
      return
    }
    creates.push(route.request().postDataJSON())
    await ok(route, { subdomain: 'fresh-store' })
  })
  await page.goto('/auth/register/owner')
  await fillOwner(page)
  await fillStore(page)
  await expect.poll(() => checks).toEqual(['new-store'])
  await expect(page.getByRole('status')).toHaveText('Checking availability…')
  await page.getByLabel('Store subdomain', { exact: true }).fill('taken-store')
  await expect(page.getByRole('status')).toHaveText('This subdomain is unavailable.')
  release()
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled()
  expect(creates).toHaveLength(0)
  await page.getByLabel('Store subdomain', { exact: true }).fill('fresh-store')
  await expect(page.getByRole('status')).toHaveText('Subdomain is available.')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your store is ready.' })).toBeVisible()
  expect(checks).toEqual(['new-store', 'taken-store', 'fresh-store', 'fresh-store'])
  expect(creates[0].subdomain).toBe('fresh-store')
})

test('validates credentials and skips the availability request for an invalid subdomain', async ({ page }) => {
  const requests = []
  await setup(page, async (route, path) => { requests.push(path); await ok(route, { available: true }) })
  await page.goto('/auth/register/owner')
  await fillOwner(page)
  await page.getByLabel('Confirm password', { exact: true }).fill('Different123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.')
  await page.getByLabel('Confirm password', { exact: true }).fill('Owner@123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Store name', { exact: true }).fill('New Store')
  await page.getByLabel('Store subdomain', { exact: true }).fill('invalid.name')
  await expect(page.getByRole('status')).toContainText('3–30 lowercase')
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled()
  expect(requests).toHaveLength(0)
})

test('retains draft on email conflict, prevents duplicate submit and allows retry', async ({ page }) => {
  let creates = 0, release
  await setup(page, async (route, path) => {
    if (path.endsWith('/check-subdomain')) { await ok(route, { available: true }); return }
    creates++
    if (creates === 1) { await new Promise(resolve => { release = resolve }); await fail(route, 409, 'Email đã tồn tại') }
    else await ok(route, { subdomain: 'new-store' })
  })
  await page.goto('/auth/register/owner'); await review(page)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect.poll(() => creates).toBe(1)
  await expect(page.getByRole('button', { name: 'Creating…', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeDisabled()
  expect(creates).toBe(1)
  release()
  await expect(page.getByRole('alert')).toHaveText('The email address or subdomain is already in use. Go back to update it.')
  await expect(page.getByText('New Store', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByLabel('Store name', { exact: true })).toHaveValue('New Store')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByLabel('Email address', { exact: true }).fill('other-owner@example.test')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your store is ready.' })).toBeVisible()
  expect(creates).toBe(2)
})

for (const width of [375, 1440]) {
  test(`Owner registration fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await setup(page, async route => ok(route, { available: true }))
    await page.goto('/auth/register/owner')
    await expect(page.getByRole('heading', { name: 'Owner details' })).toBeVisible()
    await review(page)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `test-results/owner-registration-${width}.png`, fullPage: true })
  })
}
