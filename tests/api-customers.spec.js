import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'

const base = '/api/v1/loyalty'
const date = '2026-12-01T00:00:00Z'
const ok = (route, data) => route.fulfill({ json: { success: true, data } })
const lan = {
  customerId: 5, memberCode: 'A1B2C3D4E5', fullName: 'Lan Nguyen', email: 'l***@x.test', phone: '+84****567',
  emailVerified: true, contactConsent: false, joinedAt: date, totalPoints: 550, tier: 'Gold', claimedOrders: 1,
  totalSpent: 550000, lastClaimedAt: date,
}

async function prepare(page, role, handlers) {
  await page.addInitScript(role => {
    localStorage.setItem('smartomni_lang', 'en')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({
      accessToken: 'test-access', refreshToken: 'test-refresh',
      account: { id: 1, name: 'Test user', role, tenantId: 42, tenantDomain: 'test-shop' },
    }))
  }, role)
  await page.route('**/api/v1/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    const handle = handlers[route.request().method() + ' ' + pathname]
    if (!handle) throw new Error('Unexpected API request: ' + pathname)
    return handle(route)
  })
}

const listHandler = seen => route => {
  const params = new URL(route.request().url()).searchParams
  seen?.push(Object.fromEntries(params))
  const content = params.get('q') === 'nobody' ? [] : [lan]
  return ok(route, { content, page: 0, size: 20, totalElements: content.length, totalPages: content.length, summary: { members: 3, earned: 1, consented: 0 } })
}

for (const role of ['TENANT_OWNER', 'TENANT_MANAGER']) {
  test(`${role} lists customers and opens one`, async ({ page }) => {
    const seen = []
    await prepare(page, role, {
      ['GET ' + base + '/customers']: listHandler(seen),
      ['GET ' + base + '/customers/5']: route => ok(route, {
        customer: lan, spendByPlatform: [{ platform: 'shopee', orders: 1, amount: 550000 }],
        orders: [{ orderId: 9, platform: 'shopee', platformOrderId: 'ORD-1', amount: 550000, points: 550, claimedAt: date }],
        vouchers: [{ id: 2, campaignName: 'Gold 10%', platform: 'shopee', code: 'GOLD10', status: 'issued', requestedAt: date }],
      }),
    })
    await page.goto('/merchant/customers')
    await expect(page.getByRole('link', { name: 'Customers', exact: true })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'l***@x.test' })).toBeVisible()
    expect(seen[0]).toMatchObject({ earned: 'true', page: '0', size: '20' })

    await page.getByRole('searchbox').fill('nobody')
    await expect(page.getByText('No matching customers.')).toBeVisible()
    await page.getByRole('searchbox').fill('')
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.getByRole('button', { name: 'Lan Nguyen' }).click()
    await expect(page).toHaveURL(/customer=5/)
    await expect(page.getByRole('heading', { level: 1, name: 'Lan Nguyen' })).toBeVisible()
    await expect(page.getByRole('note')).toContainText('masked')
    await expect(page.getByRole('rowheader', { name: 'ORD-1' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'GOLD10' })).toBeVisible()
    const backBtn = page.getByRole('button', { name: 'Customer list' })
    await expect(backBtn).toHaveText('')
    await page.setViewportSize({ width: 375, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await backBtn.click()
    await expect(page.getByRole('button', { name: 'Lan Nguyen' })).toBeVisible()
  })
}

test('exports every customer to CSV, ignoring the on-screen filter', async ({ page }) => {
  const seen = []
  let fail = false
  const all = Array.from({ length: 101 }, (_, i) => ({ ...lan, customerId: i + 1, fullName: `Khách ${i + 1}` }))
  all[0] = { ...all[0], memberCode: '1234E56789', fullName: '=1+1', phone: '+84912345678', contactConsent: true }
  all[100] = { ...all[100], phone: null, lastClaimedAt: null }
  await prepare(page, 'TENANT_OWNER', {
    ['GET ' + base + '/customers']: route => {
      const query = Object.fromEntries(new URL(route.request().url()).searchParams)
      if (query.size !== '100') return listHandler()(route)
      if (fail) return route.fulfill({ status: 400, json: { success: false, message: 'Export failed' } })
      seen.push(query)
      const start = Number(query.page) * 100
      return ok(route, { content: all.slice(start, start + 100), page: Number(query.page), size: 100, totalElements: 101, totalPages: 2, summary: { members: 101, earned: 100, consented: 1 } })
    },
  })
  await page.goto('/merchant/customers')
  await expect(page.getByRole('button', { name: 'Package QR card' })).toBeVisible()
  const button = page.getByRole('button', { name: 'Export CSV' })
  const downloading = page.waitForEvent('download')
  await button.click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^customers-\d{4}-\d{2}-\d{2}\.csv$/)
  const lines = (await readFile(await download.path(), 'utf8')).split('\r\n')
  expect(seen).toEqual([{ earned: 'false', page: '0', size: '100' }, { earned: 'false', page: '1', size: '100' }])
  expect(lines).toHaveLength(102)
  expect(lines[0].startsWith('\uFEFF"Member code"')).toBe(true)
  expect(lines[1]).toBe(`"'1234E56789","'=1+1","l***@x.test","(+84) 912345678","Yes","Gold","550","1","550000","2026-12-01 07:00:00","2026-12-01 07:00:00"`)
  expect(lines[101]).toBe('"A1B2C3D4E5","Khách 101","l***@x.test","","No","Gold","550","1","550000","2026-12-01 07:00:00",""')
  await expect(page.getByText('Exported 101 customers.')).toBeVisible()
  await page.screenshot({ path: 'test-results/export-csv.png' })
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  fail = true
  await button.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(button).toBeEnabled()
})

test('package QR card points at the shop sign-up page and supports custom text color, reset, and save', async ({ page }) => {
  await prepare(page, 'TENANT_OWNER', { ['GET ' + base + '/customers']: listHandler() })
  await page.goto('/merchant/customers')
  await page.getByRole('button', { name: 'Package QR card' }).click()
  const dialog = page.getByRole('dialog', { name: 'Design package QR card' })
  await expect(dialog.getByLabel('Scanned content')).toHaveValue(/test-shop\..*\/auth\/register\/customer$/)
  await expect(dialog.getByRole('button', { name: 'Print QR card' })).toBeEnabled()

  // Flip to back and verify QR preview image is visible
  await dialog.getByRole('button', { name: 'View card back' }).click()
  await expect(dialog.getByRole('img', { name: 'QR code preview' })).toBeVisible()

  // Scroll customization controls and verify header stays pinned above scrolled fields
  const scrolledCleanly = await dialog.evaluate(node => {
    const header = node.querySelector('[class*="controlsHeader"]')
    const scroller = node.querySelector('[class*="controls"]:not([class*="controlsPane"]):not([class*="controlsHeader"]):not([class*="controlsIntro"])')
    scroller.scrollTop = 180
    const headerRect = header.getBoundingClientRect()
    const scrollerRect = scroller.getBoundingClientRect()
    return Math.round(scrollerRect.top) >= Math.round(headerRect.bottom) - 1 && scroller.scrollTop > 0
  })
  expect(scrolledCleanly).toBe(true)

  // Customize display text color & heading, then save
  await dialog.getByRole('button', { name: 'Display text color: #1e3a8a' }).click()
  await expect(dialog.getByRole('button', { name: 'View card front' })).toHaveAttribute('style', /--visit-text:\s*#1e3a8a/i)
  await dialog.getByLabel('Heading').fill('Custom VIP QR')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Saved', exact: true })).toBeVisible()

  // Verify single-page A4 print layout centers and evenly spaces both card faces
  await page.context().addInitScript(() => { window.print = () => {} })
  const popupPromise = page.waitForEvent('popup')
  await dialog.getByRole('button', { name: 'Print QR card' }).click()
  const popup = await popupPromise
  await popup.emulateMedia({ media: 'print' })
  const printMetrics = await popup.evaluate(() => {
    const sheet = document.querySelector('.print-sheet').getBoundingClientRect()
    const [front, back] = [...document.querySelectorAll('.print-card')].map(el => el.getBoundingClientRect())
    const topSpace = front.top - sheet.top
    const bottomSpace = sheet.bottom - back.bottom
    const leftSpace = front.left - sheet.left
    const rightSpace = sheet.right - front.right
    const gap = back.top - front.bottom
    return {
      cardCount: document.querySelectorAll('.print-card').length,
      fitsSingleSheet: front.top >= sheet.top && back.bottom <= sheet.bottom,
      centeredX: Math.abs(leftSpace - rightSpace) <= 1,
      centeredY: Math.abs(topSpace - bottomSpace) <= 1.5,
      evenlySpacedY: Math.abs(topSpace - gap) <= 1.5 && Math.abs(bottomSpace - gap) <= 1.5,
      aspectRatio: Number((front.width / front.height).toFixed(2)),
      sameSize: Math.abs(front.width - back.width) <= 1 && Math.abs(front.height - back.height) <= 1,
    }
  })
  expect(printMetrics).toEqual({
    cardCount: 2,
    fitsSingleSheet: true,
    centeredX: true,
    centeredY: true,
    evenlySpacedY: true,
    aspectRatio: 1.67,
    sameSize: true,
  })
  const pdfBuffer = await popup.pdf({ preferCSSPageSize: true, printBackground: true })
  const pdfPageCount = (pdfBuffer.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
  expect(pdfPageCount).toBe(1)
  await popup.close()

  // Close and reopen to verify saved design persists
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Package QR card' }).click()
  await expect(dialog.getByLabel('Heading')).toHaveValue('Custom VIP QR')
  await expect(dialog.getByRole('button', { name: 'View card back' })).toHaveAttribute('style', /--visit-text:\s*#1e3a8a/i)

  // Reset via icon-only button
  await dialog.getByRole('button', { name: 'Reset to default' }).click()
  await expect(dialog.getByLabel('Heading')).toHaveValue('Scan to earn points')
  await expect(dialog.getByRole('button', { name: 'View card back' })).toHaveAttribute('style', /--visit-text:\s*#17372e/i)

  // Responsive check at 375px
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('customer verifies email when claiming and controls contact sharing', async ({ page }) => {
  let verified = false
  let consent = false
  const sent = []
  const fail = (route, status, code) => route.fulfill({ status, json: { success: false, message: code, code } })
  await prepare(page, 'CUSTOMER', {
    ['GET ' + base + '/me']: route => ok(route, {
      totalPoints: 251, tier: 'BRONZE', memberCode: 'A1B2C3D4E5', emailVerified: verified, contactConsent: consent,
      platforms: [{
        platform: 'shopee', connectionId: 10, shopName: 'SP', currentTier: null, nextTier: 'Gold', pointsToNextTier: 249,
        milestones: [{ campaignId: 31, name: 'Gold', requiredPoints: 500, discountPercent: 10, reached: false, availableQuantity: 5, reward: null }],
      }],
    }),
    ['GET ' + base + '/campaigns']: route => ok(route, []),
    ['GET ' + base + '/me/vouchers']: route => ok(route, []),
    ['POST ' + base + '/claims']: route => verified ? ok(route, { pointsAwarded: 10 }) : fail(route, 403, 'EMAIL_NOT_VERIFIED'),
    'POST /api/v1/users/me/email-verification': route => { sent.push(1); return ok(route, null) },
    'POST /api/v1/users/me/email-verification/confirm': route => {
      if (route.request().postDataJSON().code !== '123456') return fail(route, 400, 'OTP_INVALID')
      verified = true
      return ok(route, {})
    },
    ['PUT ' + base + '/me/consent']: route => { consent = route.request().postDataJSON().granted; return ok(route, {}) },
  })
  await page.goto('/customer')
  await expect(page.getByText('A1B2C3D4E5')).toBeVisible()
  const activeCard = page.locator('aside').getByLabel('Standard membership card')
  await expect(activeCard).toContainText('Standard')
  await expect(activeCard).toContainText('CURRENT TIER')
  const collection = page.getByRole('heading', { name: 'Membership card collection' }).locator('..')
  for (const tier of ['Standard', 'Gold', 'Platinum', 'Diamond']) {
    await expect(collection.getByLabel(`${tier} membership card`)).toBeVisible()
  }
  await page.getByLabel('Order number').fill('123')
  await page.getByRole('button', { name: 'Claim points' }).click()
  const dialog = page.getByRole('dialog', { name: 'Verify email' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveCSS('border-top-left-radius', '0px')
  const codeInput = dialog.getByLabel('Verification code')
  await expect(codeInput).toHaveCSS('border-top-width', '0px')
  await expect(codeInput).toHaveCSS('border-bottom-width', '1px')
  await expect(codeInput).toHaveCSS('border-top-left-radius', '0px')
  expect(sent).toHaveLength(0)
  await dialog.getByRole('button', { name: 'Send code' }).click()
  await expect(dialog.getByRole('status')).toContainText('Code sent')
  await dialog.getByLabel('Verification code').fill('000000')
  await dialog.getByRole('button', { name: 'Confirm' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('The code is incorrect.')
  await dialog.getByLabel('Verification code').fill('123456')
  await dialog.getByRole('button', { name: 'Confirm' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Verify email' })).toHaveCount(0)

  const consentSwitch = page.getByRole('checkbox', { name: /Let this shop see/ })
  await expect(consentSwitch).toHaveCSS('width', '32px')
  await expect(consentSwitch).toHaveCSS('height', '18px')
  await consentSwitch.click()
  await expect(consentSwitch).toBeChecked()
  expect(consent).toBe(true)
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('registration shares contacts only when the optional box is ticked', async ({ page }) => {
  const calls = []
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.route('**/api/v1/**', route => {
    const { pathname } = new URL(route.request().url())
    calls.push(pathname)
    if (pathname.endsWith('/register')) return ok(route, { access_token: 'a', refresh_token: 'r', user_info: { id: 5, email: 'a@x.test', role: 'CUSTOMER', tenant_id: 42, subdomain: 'test-shop' } })
    // A failed consent call must not undo a successful registration.
    if (pathname === base + '/me/consent') return route.fulfill({ status: 500, json: { success: false } })
    return ok(route, { id: 5, email: 'a@x.test', full_name: 'Lan', role: 'CUSTOMER' })
  })
  for (const tick of [false, true]) {
    calls.length = 0
    await page.goto('/auth/register/customer?subdomain=test-shop')
    await page.evaluate(() => sessionStorage.clear())
    await page.goto('/auth/register/customer?subdomain=test-shop')
    await page.getByLabel('Full name', { exact: true }).fill('Lan')
    await page.getByLabel('Email address', { exact: true }).fill('a@x.test')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByLabel('Password', { exact: true }).fill('Secret123')
    await page.getByLabel('Confirm password', { exact: true }).fill('Secret123')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    const box = page.getByRole('checkbox', { name: /I agree to let this shop/ })
    await expect(box).not.toBeChecked()
    if (tick) await box.check()
    await page.getByRole('button', { name: 'Create account', exact: true }).click()
    await expect(page).toHaveURL(/\/customer\/profile$/)
    expect(calls.includes(base + '/me/consent')).toBe(tick)
  }
})
