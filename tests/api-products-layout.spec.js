import { test, expect } from '@playwright/test'

const mapping = (id, platform, price) => ({ id, platform, platformItemId: String(id), platformPrice: price })
const catalog = () => [
  { id: 101, name: 'Basic T-shirt', imageUrl: '/images/product/black-tshirt.png', tiktokProductUrl: 'https://example.test/tiktok/basic', skus: [
    { id: 1001, skuCode: 'TS-BLK-M', variantName: 'Black / M', availableQuantity: 48, costPrice: 120000, shopeeMapping: mapping(501, 'SHOPEE', 490000), tiktokMapping: mapping(601, 'TIKTOK_SHOP', 450000), suggestedMapping: null },
    { id: 1002, skuCode: 'TS-BLK-L', variantName: 'Black / L', availableQuantity: 32, costPrice: 120000, shopeeMapping: null, tiktokMapping: null, suggestedMapping: null },
  ] },
  { id: 102, name: 'Everyday Sneakers', imageUrl: '/images/product/white-sneakers.png', skus: [
    { id: 1003, skuCode: 'SN-WHT-38', variantName: 'White / 38', availableQuantity: 0, costPrice: null, shopeeMapping: null, tiktokMapping: mapping(602, 'TIKTOK_SHOP', 790000), suggestedMapping: null },
  ] },
]

async function setup(page, { tiktokConnected = true } = {}) {
  const writes = []
  await page.addInitScript(() => {
    localStorage.setItem('smartomni_lang', 'en')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'layout-access', refreshToken: 'layout-refresh', account: { id: 7, name: 'Owner', role: 'TENANT_OWNER', backendRole: 'TENANT_ADMIN', tenantId: 42, tenantDomain: 'test-store', source: 'api' } }))
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const method = route.request().method()
    if (method !== 'GET') {
      writes.push({ path, method, query: Object.fromEntries(new URL(route.request().url()).searchParams), body: route.request().postData() ? route.request().postDataJSON() : null })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) })
    }
    const data = path.endsWith('/products/unified') ? { content: catalog() }
      : path.endsWith('/subscription/status') ? { isPro: false, planName: 'FREE' }
        : path.includes('/marketplace-connections/') ? { status: !tiktokConnected && path.includes('tiktok') ? 'DISCONNECTED' : 'CONNECTED', shopId: 'shop-1' } : []
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
  })
  await page.goto('/merchant/manager/products')
  await expect(page.getByRole('heading', { name: 'Basic T-shirt', exact: true })).toBeVisible()
  return writes
}

test('product list selection, SKU search and stock filters keep the detail pane in sync', async ({ page }) => {
  await setup(page)
  await expect(page.locator('main h1')).toHaveCount(1)
  const list = page.getByRole('navigation', { name: 'Product list' })
  for (const item of await list.getByRole('button').all()) {
    await expect(item).toHaveCSS('border-radius', '0px')
  }
  await list.getByRole('button', { name: /Everyday Sneakers/ }).click()
  const marker = await list.getByRole('button', { name: /Everyday Sneakers/ }).evaluate(element => {
    const style = getComputedStyle(element, '::before')
    return { top: style.top, bottom: style.bottom, height: parseFloat(style.height), rowHeight: element.clientHeight, gap: getComputedStyle(element.parentElement).rowGap }
  })
  expect(marker.top).toBe('0px')
  expect(marker.bottom).toBe('0px')
  expect(marker.height).toBe(marker.rowHeight)
  expect(marker.gap).toBe('0px')
  await expect(list.getByRole('button', { name: /Everyday Sneakers/ })).toHaveCSS('border-radius', '0px')
  await expect(page.getByRole('table', { name: 'SKUs for Everyday Sneakers' })).toContainText('SN-WHT-38')
  const search = page.getByRole('searchbox')
  await search.fill('ts-blk-m')
  await expect(page.getByRole('table', { name: 'SKUs for Basic T-shirt' })).toBeVisible()
  await expect(list.getByRole('button')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear search', exact: true }).click()
  await page.getByRole('combobox', { name: 'Stock filter' }).click()
  await page.getByRole('option', { name: 'Out of Stock (0)' }).click()
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('table', { name: 'SKUs for Everyday Sneakers' })).toBeVisible()
  await search.fill('no matching product')
  await expect(page.getByText('No products matched your criteria.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click()
  await expect(list.getByRole('button')).toHaveCount(2)
  await expect(search).toHaveCSS('border-radius', '999px')
  await expect(page.getByRole('combobox', { name: 'Stock filter' })).toHaveCSS('border-radius', '999px')
  await expect(page.locator('section[aria-labelledby="catalog-title"]')).toHaveCSS('border-radius', '0px')
  await expect(page.getByRole('table')).toHaveCSS('border-radius', '0px')
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(page.getByRole('table')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('one sync menu selects a marketplace and explains disconnected channels', async ({ page }) => {
  const writes = await setup(page, { tiktokConnected: false })
  const trigger = page.getByRole('button', { name: 'Sync products', exact: true })
  await expect(trigger).toHaveAttribute('data-variant', 'outline')
  await expect(page.getByRole('button', { name: 'Sync Shopee', exact: true })).toHaveCount(0)
  await trigger.click()
  await expect(page.getByRole('menuitem', { name: 'Sync TikTok Shop', exact: true })).toBeDisabled()
  await page.screenshot({ path: 'artifacts/products-sync-menu.png' })
  await page.getByRole('menuitem', { name: 'Sync Shopee', exact: true }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0].path).toBe('/api/v1/marketplace-connections/shopee/products/import')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(trigger).toBeEnabled()
})

test('inline stock and cost editors submit the selected SKU to the existing API', async ({ page }) => {
  const writes = await setup(page)
  const sku = page.getByRole('row').filter({ hasText: 'TS-BLK-M' })
  await sku.getByRole('button', { name: /Click to adjust central stock/ }).click()
  await expect(sku.getByRole('spinbutton')).toHaveCSS('border-radius', '999px')
  await expect(sku.getByRole('spinbutton')).toHaveCSS('outline-style', 'none')
  await expect(sku.getByRole('spinbutton')).toHaveCSS('box-shadow', 'none')
  await page.screenshot({ path: 'artifacts/product-stock-rounded-input.png' })
  await sku.getByRole('spinbutton').fill('23')
  await sku.getByRole('button', { name: 'Save & sync outbox', exact: true }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toEqual({ path: '/api/v1/inventory/1001/adjust', method: 'POST', query: { quantity: '23' }, body: null })
  await expect(sku.getByRole('button', { name: /Click to adjust central stock/ })).toHaveText('23')
  await sku.getByRole('button', { name: /Click to edit SKU cost price/ }).click()
  await expect(sku.getByRole('spinbutton')).toHaveCSS('border-radius', '999px')
  await expect(sku.getByRole('spinbutton')).toHaveCSS('outline-style', 'none')
  await sku.getByRole('spinbutton').fill('150000')
  await sku.getByRole('button', { name: 'Save cost price', exact: true }).click()
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[1]).toEqual({ path: '/api/v1/products/skus/1001/cost-price', method: 'PATCH', query: {}, body: { costPrice: 150000 } })
  await expect(sku.getByRole('button', { name: /Click to edit SKU cost price/ })).toContainText('150.000')
})

test('one marketplace menu exposes product links and disables unavailable destinations', async ({ page }) => {
  await setup(page)
  const trigger = page.getByRole('button', { name: 'View on marketplace', exact: true })
  await trigger.click()
  const shopee = page.getByRole('menuitem', { name: 'View Shopee', exact: true })
  const tiktok = page.getByRole('menuitem', { name: 'View TikTok Shop', exact: true })
  await expect(shopee).toHaveAttribute('target', '_blank')
  await expect(tiktok).toHaveAttribute('href', 'https://example.test/tiktok/basic')
  await expect(tiktok).toHaveAttribute('rel', 'noopener noreferrer')
  await page.screenshot({ path: 'artifacts/products-marketplace-menu.png' })
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.getByRole('navigation', { name: 'Product list' }).getByRole('button', { name: /Everyday Sneakers/ }).click()
  await trigger.click()
  await expect(page.getByRole('menuitem', { name: 'View Shopee', exact: true })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'View TikTok Shop', exact: true })).toBeDisabled()
})

test('channel filters control both marketplace columns and SKU rows', async ({ page }) => {
  await setup(page)
  const filters = page.getByRole('combobox', { name: 'Sales channel filter' })
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader', { name: 'Shopee', exact: true })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'TikTok Shop', exact: true })).toBeVisible()
  await expect(table.getByText('SKU linked', { exact: true })).toHaveCount(2)
  const linkedStatus = table.getByText('SKU linked', { exact: true }).first()
  await expect(linkedStatus).toHaveCSS('border-radius', '999px')
  await expect(linkedStatus).toHaveCSS('border-top-style', 'dashed')
  await expect(linkedStatus).toHaveAttribute('data-status-tone', 'success')
  const linkAction = table.getByRole('button', { name: '+ Link Shopee', exact: true })
  await expect(linkAction).toHaveCSS('border-top-style', 'dashed')
  await expect(linkAction).toHaveAttribute('data-status-tone', 'warning')
  await expect(filters).toHaveText('All (2)')
  await filters.click()
  await expect(page.getByRole('option', { name: 'All (2)', exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Unmapped (2)', exact: true })).toBeVisible()
  await page.screenshot({ path: 'artifacts/products-channel-select.png' })
  await page.getByRole('option', { name: 'Shopee', exact: true }).click()
  await expect(table.getByRole('columnheader', { name: 'TikTok Shop', exact: true })).toHaveCount(0)
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table).toContainText('TS-BLK-M')
  await expect(table).not.toContainText('TS-BLK-L')
  await filters.click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  await expect(table.getByRole('columnheader', { name: 'Shopee', exact: true })).toHaveCount(0)
  await expect(table.getByRole('columnheader', { name: 'TikTok Shop', exact: true })).toBeVisible()
  await filters.click()
  await page.getByRole('option', { name: /Unmapped/ }).click()
  await expect(table).toContainText('TS-BLK-L')
  await expect(table).not.toContainText('TS-BLK-M')
  await expect(table.getByRole('button', { name: '+ Link Shopee', exact: true })).toBeVisible()
  await filters.click()
  await page.getByRole('option', { name: /All \(/ }).click()
  await page.screenshot({ path: 'artifacts/products-channels-desktop.png' })
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/products-channels-mobile.png', fullPage: true })
})

test('comparison uses the shared purple dashed internal tag', async ({ page }) => {
  await setup(page)
  await page.route('https://shopee-simulator.onrender.com/**', route => route.fulfill({ json: { response: {} } }))
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  const tag = page.getByText('INTERNAL', { exact: true })
  await expect(tag).toHaveAttribute('data-status-tone', 'processing')
  await expect(tag).toHaveCSS('border-top-style', 'dashed')
  await expect(tag).toHaveCSS('border-radius', '999px')
  await page.screenshot({ path: 'artifacts/reconciliation/internal-purple-tag.png' })
  await page.getByRole('button', { name: 'Close Comparison', exact: true }).click()
  await expect(tag).toHaveCount(0)
})
