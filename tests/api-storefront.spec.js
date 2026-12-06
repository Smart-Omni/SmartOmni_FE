import { test, expect } from '@playwright/test'

const profile = { subdomain: 'real-store', storeName: 'Real Store', status: 'ACTIVE', logoUrl: 'https://images.example.test/logo.png', bannerUrl: 'https://images.example.test/banner.png', primaryColor: '#234738', supportPhone: '+84 900 123 456', address: '123 Real Street\nHo Chi Minh City' }
const auth = { access_token: 'owner-access', refresh_token: 'owner-refresh', user_info: { id: 7, email: 'owner@example.test', fullName: 'API Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'real-store' } }
const publicPath = '/api/v1/tenants/public/by-subdomain/'
const catalogPath = '/api/v1/products/public/by-subdomain/'
const emptyPage = { content: [], totalElements: 0, last: true }
const ok = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const fail = (route, status, message) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, message }) })

function tenantOrigin(baseURL, slug) {
  const url = new URL(baseURL)
  url.hostname = `${slug}.localhost`
  return url.origin
}

function apexOrigin(baseURL) {
  const url = new URL(baseURL)
  url.hostname = 'localhost'
  return url.origin
}

async function setup(page, handler, catalog = () => emptyPage) {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.route('https://images.example.test/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#234738" /></svg>' }))
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/auth/login') return ok(route, auth)
    if (path === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    if (path === '/api/v1/marketplace-connections/shopee') return ok(route, null)
    if (path.startsWith(catalogPath)) {
      expect(route.request().headers().authorization).toBeUndefined()
      const result = catalog(path, new URL(route.request().url()).searchParams)
      return result ? ok(route, result) : fail(route, 404, 'Product not found in this store')
    }
    return handler(route, path)
  })
}

async function login(page, loginUrl = '/auth/login') {
  await page.goto(loginUrl)
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
}

test('loads the public storefront on its subdomain without JWT or fixture products', async ({ page, baseURL }) => {
  await setup(page, async (route, path) => {
    expect(path).toBe(publicPath + 'real-store')
    expect(route.request().headers().authorization).toBeUndefined()
    return ok(route, profile)
  })
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  await page.goto(`${storeOrigin}/`)
  await expect(page).toHaveURL(`${storeOrigin}/`)
  await expect(page.getByRole('heading', { name: 'Real Store', exact: true })).toBeVisible()
  await expect(page.getByText('real-store.localhost', { exact: true })).toBeVisible()
  await expect(page.getByText('123 Real Street')).toBeVisible()
  await expect(page.getByRole('link', { name: '+84 900 123 456' })).toHaveAttribute('href', 'tel:+84900123456')
  await expect(page.getByRole('img', { name: 'Real Store logo' })).toHaveAttribute('src', profile.logoUrl)
  await expect(page.getByRole('img', { name: 'Real Store banner' })).toHaveAttribute('src', profile.bannerUrl)
  await expect(page.getByRole('heading', { name: 'This store has no products on sale yet.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/auth/register/customer')
  await expect(page.getByRole('navigation', { name: 'Breadcrumb', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Stores', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Back to store settings', exact: true })).toHaveCount(0)
  await expect(page.locator('a[href*="/stores"]')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Ask product assistant|Saved products/ })).toHaveCount(0)
  await expect(page.getByText('Everyday Studio', { exact: true })).toHaveCount(0)
})

test('tenant host opens its storefront at root and registers customer against that shop', async ({ page, baseURL }) => {
  let registerPayload
  await setup(page, (route, path) => {
    if (path === '/api/v1/auth/register') {
      registerPayload = route.request().postDataJSON()
      return ok(route, {
        access_token: 'customer-access', refresh_token: 'customer-refresh',
        user_info: { id: 12, email: registerPayload.email, full_name: registerPayload.full_name, role: 'CUSTOMER', tenant_id: 42, subdomain: 'real-store' },
      })
    }
    if (path === '/api/v1/users/me') {
      return ok(route, { id: 12, email: registerPayload.email, full_name: registerPayload.full_name, role: 'CUSTOMER', tenant_id: 42, subdomain: 'real-store' })
    }
    expect(path).toBe(publicPath + 'real-store')
    expect(route.request().headers().authorization).toBeUndefined()
    return ok(route, profile)
  })
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  await page.goto(`${storeOrigin}/`)
  await expect(page).toHaveURL(`${storeOrigin}/`)
  await expect(page.getByRole('heading', { name: 'Real Store', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Sign up' }).click()
  await expect(page).toHaveURL(`${storeOrigin}/auth/register/customer`)
  await expect(page.getByLabel('Store subdomain')).toHaveCount(0)
  await page.getByLabel('Full name').fill('Shopper One')
  await page.getByLabel('Email address').fill('shopper@example.test')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Account security', exact: true })).toBeVisible()
  await expect(page.getByLabel('Store subdomain')).toHaveCount(0)
  await page.getByLabel('Password', { exact: true }).fill('Secret123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Secret123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review details', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(`${storeOrigin}/customer/profile`)
  expect(registerPayload.subdomain).toBe('real-store')
})

test('legacy /store/:slug routes redirect to the canonical tenant subdomain', async ({ page, baseURL }) => {
  await setup(page, (route, path) => {
    expect(path).toBe(publicPath + 'real-store')
    return ok(route, profile)
  }, path => path === catalogPath + 'real-store/501' ? shirt : emptyPage)
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  await page.goto('/store/real-store')
  await expect(page).toHaveURL(`${storeOrigin}/`)
  await expect(page.getByRole('heading', { name: 'Real Store', exact: true })).toBeVisible()
  await page.goto('/store/real-store/products/501')
  await expect(page).toHaveURL(`${storeOrigin}/products/501`)
  await expect(page.getByRole('heading', { name: 'Áo thun Inkfruit' })).toBeVisible()
})

test('404 and inactive storefront never show fixtures or stale data', async ({ page, baseURL }) => {
  await setup(page, (route, path) => path.endsWith('/locked-store') ? ok(route, { ...profile, subdomain: 'locked-store', status: 'LOCKED' }) : fail(route, 404, 'Không tìm thấy cửa hàng'))
  await page.goto(`${tenantOrigin(baseURL, 'everyday-studio')}/`)
  await expect(page.getByRole('heading', { name: 'Storefront unavailable.' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('not publicly available')
  await expect(page.getByText('Everyday Studio', { exact: true })).toHaveCount(0)
  await page.goto(`${tenantOrigin(baseURL, 'locked-store')}/`)
  await expect(page.getByRole('heading', { name: 'Storefront unavailable.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Real Store' })).toHaveCount(0)
})

test('server failure has a retry that can load the storefront', async ({ page, baseURL }) => {
  let broken = true
  await setup(page, route => broken ? fail(route, 503, 'Service temporarily unavailable') : ok(route, { ...profile, logoUrl: null, bannerUrl: null }))
  await page.goto(`${tenantOrigin(baseURL, 'real-store')}/`)
  await expect(page.getByRole('alert')).toHaveText('Service temporarily unavailable')
  broken = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Real Store' })).toBeVisible()
})

test('owner preview uses own JWT after anonymous 404 and disappears on logout', async ({ page, baseURL }) => {
  let authenticatedReads = 0
  await setup(page, (route, path) => {
    expect(path).toBe(publicPath + 'real-store')
    if (route.request().headers().authorization === 'Bearer owner-access') { authenticatedReads++; return ok(route, profile) }
    return fail(route, 404, 'Not found')
  })
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  await login(page, `${storeOrigin}/auth/login`)
  await page.goto(`${storeOrigin}/`)
  await expect(page.getByRole('status').filter({ hasText: 'Workspace preview' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Real Store' })).toBeVisible()
  expect(authenticatedReads).toBe(1)
  await page.evaluate(() => { sessionStorage.removeItem('smartomni.api-session.v1'); window.dispatchEvent(new Event('smartomni:api-session')) })
  await expect(page.getByRole('heading', { name: 'Storefront unavailable.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Real Store' })).toHaveCount(0)
  expect(authenticatedReads).toBe(1)
})

test('does not send tenant credentials while opening a different tenant storefront', async ({ page, baseURL }) => {
  await setup(page, (route, path) => {
    expect(path).toBe(publicPath + 'another-store')
    expect(route.request().headers().authorization).toBeUndefined()
    return fail(route, 404, 'Not found')
  })
  await login(page)
  await page.goto(`${tenantOrigin(baseURL, 'another-store')}/`)
  await expect(page.getByRole('heading', { name: 'Storefront unavailable.' })).toBeVisible()
})

test('removed store lookup redirects to the current site home', async ({ page, baseURL }) => {
  await setup(page, (route, path) => { expect(path).toBe(publicPath + 'real-store'); return ok(route, profile) })
  await page.goto(`${apexOrigin(baseURL)}/stores`)
  await expect(page).toHaveURL(`${apexOrigin(baseURL)}/`)
  await expect(page.getByRole('heading', { name: 'Find a storefront.' })).toHaveCount(0)
  await page.goto(`${tenantOrigin(baseURL, 'real-store')}/stores`)
  await expect(page).toHaveURL(`${tenantOrigin(baseURL, 'real-store')}/`)
  await expect(page.getByRole('heading', { name: 'Real Store' })).toBeVisible()
})

for (const role of ['TENANT_OWNER', 'TENANT_MANAGER', 'CUSTOMER', 'SUPER_ADMIN']) {
  test(`store return icon is restricted to tenant roles: ${role}`, async ({ page, baseURL }) => {
    await setup(page, route => ok(route, profile))
    await page.addInitScript(role => {
      sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'role-test', refreshToken: 'refresh-test', account: { id: 7, role, backendRole: role === 'TENANT_OWNER' ? 'TENANT_ADMIN' : role === 'TENANT_MANAGER' ? 'MANAGER' : role, tenantId: 42, tenantDomain: 'real-store', source: 'api' } }))
    }, role)
    await page.goto(`${tenantOrigin(baseURL, 'real-store')}/`)
    await expect(page.getByRole('heading', { name: 'Real Store', exact: true })).toBeVisible()
    const icon = page.getByRole('link', { name: 'Back to store settings', exact: true })
    if (role.startsWith('TENANT_')) {
      await expect(icon).toBeVisible()
      await expect(icon).toHaveAttribute('href', role === 'TENANT_OWNER' ? '/merchant/profile?tab=store' : '/merchant/shops')
    } else await expect(icon).toHaveCount(0)
    await expect(page.locator('a[href*="/stores"]')).toHaveCount(0)
  })
}

test('flash-sale and assistant routes cannot render mock catalog in API mode', async ({ page, baseURL }) => {
  await setup(page, route => ok(route, profile))
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  for (const route of ['assistant', 'flash-sale']) {
    await page.goto(`${storeOrigin}/${route}`)
    await expect(page.getByRole('heading', { name: 'This page is not available yet.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to storefront' })).toHaveAttribute('href', '/')
    await expect(page.getByRole('button', { name: /Send question|Send message/ })).toHaveCount(0)
  }
})

for (const role of ['CUSTOMER', 'TENANT_OWNER']) {
  test(`tenant preview rejects another store or role before fetching: ${role}`, async ({ page }) => {
    let reads = 0
    await setup(page, (route, path) => {
      if (path.startsWith(publicPath)) reads++
      return ok(route, null)
    })
    await page.addInitScript(role => sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'test', refreshToken: 'refresh', account: { id: 7, role, tenantId: 42, tenantDomain: 'real-store', source: 'api' } })), role)
    await page.goto('/merchant/store-preview/another-store')
    await expect(page).toHaveURL(role === 'CUSTOMER' ? /\/customer\/profile$/ : /\/merchant\/shops$/)
    expect(reads).toBe(0)
  })
}

test('owner saves all supported storefront fields through API and sees them on subdomain preview', async ({ page, baseURL }) => {
  let current = { ...profile }
  let submitted
  await setup(page, (route, path) => {
    if (path === '/api/v1/tenants/me') return ok(route, { companyName: 'Real Tenant', subdomain: 'real-store', storefront: current })
    if (path === '/api/v1/tenants/storefront') {
      expect(route.request().method()).toBe('PUT')
      expect(route.request().headers().authorization).toBe('Bearer owner-access')
      submitted = route.request().postDataJSON(); current = { ...current, ...submitted }
      return ok(route, { subdomain: 'real-store', storefront: current })
    }
    if (path === publicPath + 'real-store') return ok(route, current)
    throw new Error('Unexpected API: ' + path)
  })
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  await login(page)
  await page.goto('/merchant/settings/profile')
  await expect(page.getByRole('link', { name: 'Preview storefront' })).toHaveAttribute('href', `${storeOrigin}/`)
  await expect(page.getByText('real-store.localhost', { exact: true })).toBeVisible()
  await page.getByLabel('Store name', { exact: true }).fill('Renamed Store')
  await page.getByLabel('Contact phone', { exact: true }).fill('0901234567')
  await page.getByRole('textbox', { name: 'Store address', exact: true }).fill('456 New Street')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Store information saved to the backend.')
  expect(Object.keys(submitted).sort()).toEqual(['address', 'bannerUrl', 'logoUrl', 'primaryColor', 'storeName', 'supportPhone'])
  await page.goto(`${storeOrigin}/`)
  await expect(page.getByRole('heading', { name: 'Renamed Store' })).toBeVisible()
  await expect(page.getByText('456 New Street')).toBeVisible()
})

test('failed settings save preserves form and does not report success', async ({ page }) => {
  await setup(page, (route, path) => path === '/api/v1/tenants/me' ? ok(route, { companyName: 'Real Tenant', subdomain: 'real-store', storefront: profile }) : fail(route, 500, 'Save failed'))
  await login(page)
  await page.goto('/merchant/settings/profile')
  await page.getByLabel('Store name', { exact: true }).fill('Unsaved Store')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Save failed')
  await expect(page.getByLabel('Store name', { exact: true })).toHaveValue('Unsaved Store')
  await expect(page.getByText('Store information saved to the backend.')).toHaveCount(0)
})

const shirt = {
  id: 501, name: 'Áo thun Inkfruit', description: 'Cotton 100%', imageUrl: null,
  variants: [
    { id: 11, variantName: 'Đen / S', offers: [
      { platform: 'tiktok_shop', price: 159000, currency: 'VND', available: true, url: 'https://tiktok.example.test/product/77' },
      { platform: 'shopee', price: 169000, currency: 'VND', available: true, url: 'https://shopee.example.test/product/88' },
    ] },
    { id: 12, variantName: 'Đen / M', offers: [
      { platform: 'tiktok_shop', price: 167000, currency: 'VND', available: false, url: 'https://tiktok.example.test/product/77' },
    ] },
  ],
}
const mug = { id: 502, name: 'Cốc sứ', description: null, imageUrl: 'https://images.example.test/mug.png',
  variants: [{ id: 21, variantName: 'Standard', offers: [{ platform: 'shopee', price: 60000, currency: 'VND', available: false, url: null }] }] }

test('catalog lists real products and searches on the server', async ({ page, baseURL }) => {
  const searches = []
  await setup(page, route => ok(route, profile), (path, params) => {
    expect(path).toBe(catalogPath + 'real-store')
    searches.push(params.get('search'))
    const items = params.get('search') ? [mug] : [shirt, mug]
    return { content: items, totalElements: items.length, last: true }
  })
  await page.goto(`${tenantOrigin(baseURL, 'real-store')}/`)
  await expect(page.getByRole('status').filter({ hasText: '2 products' })).toBeVisible()
  const card = page.getByRole('article').filter({ hasText: 'Áo thun Inkfruit' })
  await expect(card).toContainText('159.000')
  await expect(card).toContainText('2 options')
  await expect(card).toContainText('TikTok Shop / Shopee')
  await expect(card.getByText('No image')).toBeVisible()
  await expect(page.getByRole('article').filter({ hasText: 'Cốc sứ' })).toContainText('Sold out')
  await page.getByLabel('Search this store').fill('cốc')
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(page.getByRole('heading', { name: 'Results for “cốc”' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  expect(searches).toEqual([null, 'cốc'])
})

test('redesigned storefront keeps pagination, languages and mobile browsing functional', async ({ page, baseURL }) => {
  const images = ['headphone.png', 'tote.png', 'white-sneakers.png', 'mouse.png', 'keyboard.png', 'black-tshirt.png', 'watch-face.png', 'astronomy-watch.png', 'headphone.png']
  const products = Array.from({ length: 15 }, (_, index) => ({ ...shirt, id: 600 + index, name: ['Studio headphones', 'Everyday tote', 'Classic sneakers', 'Wireless mouse', 'Studio keyboard', 'Cotton tee', 'Minimal watch', 'Astronomy watch', 'Wireless headphones'][index] || `Studio product ${index + 1}`, imageUrl: `/images/product/${images[index % images.length]}` }))
  const store = { ...profile, bannerUrl: '/images/profile-cover.webp', logoUrl: null }
  const requests = []
  await setup(page, route => ok(route, store), (_path, params) => {
    requests.push(Object.fromEntries(params))
    expect(params.get('size')).toBe('15')
    if (params.get('search')) return { content: [mug], totalElements: 1, totalPages: 1, last: true }
    return { content: params.get('page') === '1' ? [{ ...mug, id: 699 }] : products, totalElements: 16, totalPages: 2, last: params.get('page') === '1' }
  })
  await page.goto(`${tenantOrigin(baseURL, 'real-store')}/`)
  await expect(page.getByRole('article')).toHaveCount(15)
  await expect(page.getByRole('button', { name: 'Previous page', exact: true })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'All products', exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/storefront-redesign-desktop.png', fullPage: true })
  await page.getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect(page).toHaveURL(/\?page=2$/)
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled()
  expect(requests.map(item => item.page)).toEqual(['0', '1'])
  await expect(page.getByRole('button', { name: 'Discover more', exact: true })).toHaveCount(0)
  for (const width of [768, 375]) {
    await page.setViewportSize({ width, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.getByLabel('Search this store')).toBeVisible()
    await page.screenshot({ path: `artifacts/storefront-redesign-${width}.png`, fullPage: true })
  }
  for (const name of ['Tiếng Việt', '한국어', '日本語', 'English']) {
    await page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語', exact: true }).click()
    await page.getByRole('option', { name, exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語', exact: true })).toContainText(name)
    await expect(page.getByRole('article')).toHaveCount(1)
    await expect(page).toHaveURL(/\?page=2$/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.goBack()
  await expect(page.getByRole('article')).toHaveCount(15)
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByLabel('Search this store').fill('cốc')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/\?q=/)
  await expect(page).not.toHaveURL(/page=/)
  await expect(page.getByRole('heading', { name: 'Results for “cốc”', exact: true })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled()
  expect(requests.at(-1)).toMatchObject({ page: '0', size: '15', search: 'cốc' })
})

test('product detail lets a shopper pick an option and opens the marketplace in a new tab', async ({ page, baseURL }) => {
  await setup(page, route => ok(route, profile), path => path === catalogPath + 'real-store/501' ? { ...shirt, imageUrl: '/images/product/black-tshirt.png' }
    : path === catalogPath + 'real-store' ? { content: [shirt], totalElements: 1, last: true } : null)
  const storeOrigin = tenantOrigin(baseURL, 'real-store')
  await page.goto(`${storeOrigin}/`)
  await page.getByRole('link', { name: 'Áo thun Inkfruit', exact: true }).click()
  await expect(page).toHaveURL(`${storeOrigin}/products/501`)
  await expect(page.getByRole('heading', { name: 'Áo thun Inkfruit' })).toBeVisible()
  const tiktok = page.getByRole('link', { name: /Buy on TikTok Shop/ })
  await expect(tiktok).toHaveAttribute('href', 'https://tiktok.example.test/product/77')
  await expect(tiktok).toHaveAttribute('target', '_blank')
  await expect(tiktok).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(page.getByRole('link', { name: /Buy on Shopee/ })).toHaveAttribute('href', 'https://shopee.example.test/product/88')
  await page.screenshot({ path: 'artifacts/product-detail-redesign-desktop.png', fullPage: true })
  await page.getByRole('button', { name: 'Đen / M' }).click()
  await expect(page.getByRole('button', { name: 'Đen / M' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: /Buy on/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sold out' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Real Store', exact: true })).toHaveCount(0)
  await page.goto(`${storeOrigin}/products/999`)
  await expect(page.getByRole('heading', { name: 'Product not found.' })).toBeVisible()
})

test('shop assistant opens on the right, sends product context and restores focus on close', async ({ page, baseURL }) => {
  const questions = []
  await setup(page, (route, path) => {
    if (path === '/api/v1/ai/public/storefront/real-store/chat') {
      expect(route.request().headers().authorization).toBeUndefined()
      questions.push(route.request().postDataJSON())
      return ok(route, { reply: 'This cotton shirt is available in two options.', inScope: true })
    }
    return ok(route, profile)
  }, path => path.endsWith('/501') ? shirt : emptyPage)
  await page.goto(`${tenantOrigin(baseURL, 'real-store')}/products/501?option=11`)
  const launcher = page.getByRole('button', { name: 'Open shop assistant', exact: true })
  await expect(launcher).toHaveCSS('background-color', 'rgb(35, 71, 56)')
  await launcher.click()
  const dialog = page.getByRole('dialog', { name: 'Real Store assistant', exact: true })
  const question = dialog.getByRole('textbox', { name: 'Your question', exact: true })
  await expect(question).toBeFocused()
  await expect.poll(async () => {
    const box = await dialog.boundingBox()
    return { top: Math.round(box.y), right: Math.round(box.x + box.width), height: Math.round(box.height) }
  }).toEqual({ top: 0, right: page.viewportSize().width, height: page.viewportSize().height })
  await expect(dialog.getByText('OMNIKAT AI', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/store-chat-desktop.png', animations: 'disabled' })
  await question.fill('What options are available?')
  await question.press('Enter')
  await expect(dialog.getByText('This cotton shirt is available in two options.', { exact: true })).toBeVisible()
  expect(questions).toEqual([{ message: 'What options are available?', productId: 501, variantId: 11 }])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(launcher).toBeFocused()
  await launcher.click()
  await expect(dialog.getByText('This cotton shirt is available in two options.', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Clear conversation', exact: true }).click()
  await expect(dialog.getByText('This cotton shirt is available in two options.', { exact: true })).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(question).toBeVisible()
  await expect.poll(async () => Math.round((await dialog.boundingBox()).width)).toBe(375)
  const box = await dialog.boundingBox()
  expect(Math.round(box.x + box.width)).toBe(375)
  expect(Math.round(box.y)).toBe(0)
  expect(Math.round(box.height)).toBe(812)
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/store-chat-mobile.png', animations: 'disabled' })
  await dialog.getByRole('button', { name: 'Close assistant', exact: true }).click()
  await expect(dialog).toHaveCount(0)
})

test('product page fits a phone-sized screen', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await setup(page, route => ok(route, profile), path => path.endsWith('/501') ? { ...shirt, imageUrl: '/images/product/black-tshirt.png' } : { content: [shirt, mug], totalElements: 2, last: true })
  await page.goto(`${tenantOrigin(baseURL, 'real-store')}/products/501`)
  await expect(page.getByRole('link', { name: /Buy on TikTok Shop/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/product-detail-redesign-mobile.png', fullPage: true })
})
