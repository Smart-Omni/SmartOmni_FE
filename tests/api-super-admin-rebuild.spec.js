import { test, expect } from '@playwright/test'
import en from '../src/shared/i18n/locales/en/admin.js'
import vi from '../src/shared/i18n/locales/vi/admin.js'
import { readFileSync } from 'node:fs'

const dictionaries = { en, vi, ...Object.fromEntries(['ko', 'ja'].map(lang => [lang, JSON.parse(readFileSync(`src/shared/i18n/locales/${lang}.json`, 'utf8')).admin])) }
const store = { id: 42, name: 'Demo Store', companyName: 'Demo Store', subdomain: 'demo-store', status: 'ACTIVE', createdAt: '2026-12-01T00:00:00Z' }
const ticket = { id: 3, tenantId: 42, tenantName: 'Demo Store', subject: 'Store access', description: 'Please review access', status: 'OPEN', priority: 'HIGH', createdAt: '2026-12-01T00:00:00Z' }
const log = { id: 4, tenantId: 42, eventType: 'LOGIN_FAILURE', severity: 'HIGH', reviewStatus: 'OPEN', detectedAt: '2026-12-01T00:00:00Z' }
const plan = { id: 1, name: 'PRO', price: 199000, billingInterval: 'MONTHLY', isActive: true, maxSkus: 500, maxMarketplaceConnections: 2, storageLimitMb: 1024, featureFlags: { ai_features: true } }
const model = { id: 5, tenantId: 42, modelType: 'DEMAND_FORECASTING', versionNumber: 2, rmse: 0.12, status: 'ACTIVE' }

async function setup(page) {
  await page.addInitScript(() => {
    localStorage.setItem('smartomni_lang', 'en')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'admin', refreshToken: 'refresh', account: { id: 1, role: 'SUPER_ADMIN', backendRole: 'SUPER_ADMIN', name: 'Platform Admin', email: 'admin@example.test', source: 'api' } }))
  })
  const writes = []
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const method = route.request().method()
    const ok = data => route.fulfill({ json: { success: true, data } })
    if (method !== 'GET') { writes.push({ path, method, body: route.request().postDataJSON() }); return ok(null) }
    const data = {
      '/api/v1/tenants': [store], '/api/v1/users': [{ id: 7, email: 'manager@example.test', role: 'MANAGER', status: 'ACTIVE' }],
      '/api/v1/support-tickets': [ticket], '/api/v1/security-audit-logs': [log], '/api/v1/subscription-plans': [plan], '/api/v1/ai/models': [model],
    }[path]
    if (data) return ok({ content: data, totalPages: 1, totalElements: data.length, total_pages: 1, total_elements: data.length })
    if (path.endsWith('/impact')) return ok({ affectedTenantsCount: 2, activeAiTrainingJobsCount: 0 })
    throw new Error('Unexpected admin API: ' + method + ' ' + path)
  })
  return writes
}

test('Super Admin groups pages into tabs and translates all six sections in four languages', async ({ page }) => {
  await setup(page)
  const cases = [['tenants', 'accounts', 'tenant_directory'], ['users', 'accounts', null], ['tickets', 'operations', 'support_tickets'], ['security', 'operations', 'security_rls_audit_logs'], ['plans', 'configuration', 'subscription_plans_feature_flags'], ['ai-models', 'configuration', 'ai_model_versions']]
  for (const [route, group] of cases) {
    await page.goto('/admin/' + route)
    await expect(page.getByRole('heading', { name: en.groups[group], level: 1 })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    const field = page.getByRole('main').locator('input, select').first()
    if (await field.count()) {
      await field.focus()
      await expect(field).toHaveCSS('outline-style', 'none')
      await expect(field).toHaveCSS('box-shadow', 'none')
      await expect(field).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    }
    const pagination = page.getByRole('main').locator('footer > nav')
    if (await pagination.count()) {
      const footerBox = await pagination.locator('..').boundingBox()
      const navigationBox = await pagination.boundingBox()
      expect(Math.abs(navigationBox.x + navigationBox.width / 2 - footerBox.x - footerBox.width / 2)).toBeLessThan(2)
    }
    for (const [lang, label] of [['vi', 'Tiếng Việt'], ['ko', '한국어'], ['ja', '日本語'], ['en', 'English']]) {
      await page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語' }).click()
      await page.getByRole('option', { name: label, exact: true }).click()
      await expect(page.getByRole('heading', { name: dictionaries[lang].groups[group], level: 1 })).toBeVisible()
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(0)
      await expect(page.locator('main')).not.toContainText(/admin\.(?:text|codes|messages|plans)\./)
    }
  }
  await expect(page.getByRole('link', { name: 'Upgrade Pro', exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'artifacts/super-admin-models.png', fullPage: true })
})

test('Super Admin sidebar collapses and opens on mobile without overflowing', async ({ page }) => {
  await setup(page)
  await page.goto('/admin/tenants')
  await expect(page.getByRole('table')).toBeVisible()
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/super-admin-collapsed.png' })
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click()
  await page.screenshot({ path: 'artifacts/super-admin-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Workspace menu', exact: true }).click()
  await page.getByRole('button', { name: en.groups.configuration, exact: true }).click()
  await page.getByRole('link', { name: en.nav.subscriptionPlans, exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/plans$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/super-admin-mobile.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route('**/api/v1/users?**', route => route.fulfill({ json: { success: true, data: { content: [], totalPages: 1, totalElements: 0 } } }))
  await page.goto('/admin/users')
  const empty = page.getByRole('status', { name: '' }).filter({ hasText: 'No users match' })
  await expect(empty).toBeVisible()
  await expect(empty).toHaveCSS('text-align', 'center')
  const footer = page.getByRole('main').locator('footer')
  const footerBox = await footer.boundingBox()
  const panelBox = await footer.locator('..').boundingBox()
  expect(Math.abs(footerBox.y + footerBox.height - panelBox.y - panelBox.height)).toBeLessThan(2)
  await page.screenshot({ path: 'artifacts/super-admin-empty.png', fullPage: true })
})

test('translated admin controls preserve status, lock and review API contracts', async ({ page }) => {
  const writes = await setup(page)
  await page.goto('/admin/tenants')
  await page.getByRole('button', { name: 'Lock tenant', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.screenshot({ path: 'artifacts/super-admin-lock-form.png' })
  await dialog.getByLabel('Lock reason', { exact: true }).fill('Security check')
  await dialog.getByRole('button', { name: 'Confirm lock', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes.at(-1)).toMatchObject({ method: 'POST' })
  await page.goto('/admin/security')
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await dialog.getByRole('combobox', { name: 'Review status', exact: true }).selectOption('DISMISSED')
  await dialog.getByLabel('Review note', { exact: true }).fill('Verified')
  await dialog.getByRole('button', { name: 'Confirm review', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes.at(-1).body).toMatchObject({ reviewStatus: 'DISMISSED', reviewNote: 'Verified' })
})


test('plan table retains edit, deactivate and create API contracts and fits mobile', async ({ page }) => {
  const writes = await setup(page)
  await page.route('**/api/v1/subscription-plans', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { success: true, data: [{ ...plan, id: 2, name: 'FREE', price: 0, maxSkus: 100, maxMarketplaceConnections: 1, featureFlags: {} }, { ...plan, maxSkus: 2147483647, maxMarketplaceConnections: 2147483647 }] } })
    : route.fallback())
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/admin/plans')
  const pro = page.getByRole('row').filter({ has: page.getByText('PRO', { exact: true }) })
  await expect(pro).toContainText('AI analysis')
  await expect(pro).not.toContainText('ai_features')
  await page.screenshot({ path: 'artifacts/super-admin-plan-table.png', fullPage: true })
  await pro.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.screenshot({ path: 'artifacts/super-admin-plan-form.png' })
  await dialog.getByLabel('Price (VND)', { exact: true }).fill('299000')
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes.at(-1)).toMatchObject({ method: 'PUT', path: '/api/v1/subscription-plans/1', body: { price: 299000, featureFlags: { ai_features: true } } })
  await pro.getByRole('button', { name: 'Deactivate', exact: true }).click()
  await dialog.getByRole('button', { name: 'Confirm deactivation', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/v1/subscription-plans/1' })
  await page.getByRole('button', { name: 'Create plan', exact: true }).click()
  await dialog.getByLabel('Plan name', { exact: true }).fill('TEAM')
  await dialog.getByRole('button', { name: 'Create subscription plan', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes.at(-1)).toMatchObject({ method: 'POST', path: '/api/v1/subscription-plans', body: { name: 'TEAM' } })
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(pro).toBeVisible()
  await page.screenshot({ path: 'artifacts/super-admin-plan-table-mobile.png', fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
