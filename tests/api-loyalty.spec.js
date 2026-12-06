import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})

async function chooseTierOption(page, trigger, text) {
  await trigger.click()
  const options = page.getByRole('option')
  await (text ? options.filter({ hasText: text }).first() : options.first()).click()
}

const base = '/api/v1/loyalty'
const date = '2026-12-01T00:00:00Z'
const campaign = {
  id: 15, name: 'Holiday reward', platform: 'tiktok_shop', shopName: 'Test Shop',
  discountPercent: 10, requiredPoints: 100, quantity: 5, availableQuantity: 5,
  status: 'active', startsAt: date, endsAt: '2026-12-31T00:00:00Z', provisioningMode: 'import',
}
const roles = { CUSTOMER: 11, TENANT_MANAGER: 12 }
const ok = (route, data) => route.fulfill({ json: { success: true, data } })

async function prepare(page, role, handlers) {
  await page.addInitScript(({ id, role }) => {
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({
      accessToken: 'test-access', refreshToken: 'test-refresh',
      account: { id, name: 'Test user', role, backendRole: role === 'TENANT_MANAGER' ? 'MANAGER' : role, tenantId: 42 },
    }))
  }, { role, id: roles[role] })
  await page.route('**/api/v1/**', async route => {
    expect(route.request().headers().authorization).toBe('Bearer test-access')
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/v1/tenants/subscription/status') return ok(route, { isPro: false, planName: 'FREE' })
    const handle = handlers[route.request().method() + ' ' + pathname]
    if (!handle) throw new Error('Unexpected API request: ' + pathname)
    await handle(route)
  })
}

test('customer claims an order, reads the updated membership and requests a voucher', async ({ page }) => {
  const orderId = '5760028171077135663'
  let claim
  let voucher
  await prepare(page, 'CUSTOMER', {
    ['GET ' + base + '/me']: route => ok(route, { totalPoints: claim ? 150 : 0, tier: 'BRONZE', nextTier: 'SILVER', pointsToNextTier: 350 }),
    ['GET ' + base + '/me/claims']: route => ok(route, claim ? [claim] : []),
    ['POST ' + base + '/claims']: route => {
      expect(route.request().postDataJSON()).toEqual({ platformOrderId: orderId })
      claim = { id: 1, orderId: 901, pointsAwarded: 150, eligibleAmountVnd: 150000, claimedAt: date }
      return ok(route, claim)
    },
    ['GET ' + base + '/campaigns']: route => ok(route, [campaign]),
    ['GET ' + base + '/me/vouchers']: route => ok(route, voucher ? [voucher] : []),
    ['POST ' + base + '/me/reward-requests']: route => {
      expect(route.request().postDataJSON()).toEqual({ campaignId: 15, idempotencyKey: expect.any(String) })
      voucher = { id: 1, campaignId: 15, campaignName: campaign.name, status: 'pending', requestedAt: date }
      return ok(route, voucher)
    },
  })
  await page.goto('/customer')
  await expect(page.getByText('BRONZE')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Membership & rewards' })).toBeVisible()
  await page.screenshot({ path: 'artifacts/customer-membership-merged-1440.png', fullPage: true })
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/customer-membership-merged-375.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByLabel('Order number').fill(' ' + orderId + ' ')
  await page.getByRole('button', { name: 'Claim points' }).click()
  await expect(page.getByText('You earned 150 points.')).toBeVisible()
  await page.getByRole('tab', { name: 'Points history', exact: true }).click()
  await expect(page.getByRole('rowheader', { name: '901' })).toBeVisible()
  await page.getByRole('tab', { name: 'Vouchers & rewards', exact: true }).click()
  await expect(page.getByText('Available loyalty points: 150')).toBeVisible()
  await page.getByRole('button', { name: 'Request voucher' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByRole('cell', { name: 'pending' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'pending' }).locator('[data-status-tone]')).toHaveCSS('border-top-style', 'dashed')
  voucher = { ...voucher, status: 'issued', code: 'HOLIDAY-10' }
  await page.getByRole('button', { name: 'Refresh requests' }).click()
  await expect(page.getByRole('cell', { name: 'HOLIDAY-10' })).toBeVisible()
})

test('tenant manager creates and updates a campaign and reads issuance results', async ({ page }) => {
  let saved
  await prepare(page, 'TENANT_MANAGER', {
    'GET /api/v1/marketplace-connections/tiktok-shop': route => ok(route, { id: 9, status: 'CONNECTED', shopName: 'Test Shop' }),
    'GET /api/v1/marketplace-connections/shopee': route => ok(route, null),
    ['GET ' + base + '/campaigns']: route => ok(route, saved ? [saved] : []),
    ['GET ' + base + '/tiers']: route => ok(route, []),
    'GET /api/v1/tenants/subscription/status': route => ok(route, null),
    ['POST ' + base + '/campaigns']: route => {
      const body = route.request().postDataJSON()
      expect(body).toEqual({
        name: campaign.name, connectionId: '9', discountPercent: '10', requiredPoints: '100',
        quantity: 5, provisioningMode: 'import', externalCouponId: 'coupon-10',
        status: 'draft', startsAt: expect.any(String), endsAt: expect.any(String),
      })
      saved = { ...campaign, ...body }
      return ok(route, saved)
    },
    ['PATCH ' + base + '/campaigns/15']: route => {
      const body = route.request().postDataJSON()
      expect(body).toMatchObject({ status: 'active', externalCouponId: 'coupon-10' })
      expect(body).not.toHaveProperty('connectionId')
      saved = { ...saved, ...body }
      return ok(route, saved)
    },
    ['GET ' + base + '/reward-requests']: route => ok(route, [
      { id: 1, customerId: 11, campaignName: campaign.name, status: 'failed', failureReason: 'Coupon unavailable', requestedAt: date },
    ]),
  })
  await page.goto('/merchant/vouchers')
  await page.getByRole('button', { name: 'New campaign' }).click()
  await page.getByLabel('Connected shop').selectOption('9')
  await page.getByLabel('Campaign name').fill(campaign.name)
  await page.getByLabel('Discount (%)').fill('10')
  await page.getByLabel('Required points').fill('100')
  await page.getByLabel('Voucher quantity').fill('5')
  await page.getByLabel('Marketplace coupon ID (optional)').fill('coupon-10')
  await page.getByLabel('Starts (local time)').fill('2026-12-01T00:00')
  await page.getByLabel('Ends (local time)').fill('2026-12-31T00:00')
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const dialog = page.getByRole('dialog')
    const box = await dialog.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
    await page.screenshot({ path: `artifacts/voucher-campaign-form-${width}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Save campaign' }).click()
  await expect(page.getByRole('cell', { name: 'draft' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit campaign' }).click()
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('active')
  await page.getByRole('button', { name: 'Save campaign' }).click()
  await expect(page.getByRole('cell', { name: 'active' })).toBeVisible()
  await page.getByRole('link', { name: 'View voucher requests' }).click()
  await expect(page.getByRole('cell', { name: 'Coupon unavailable' })).toBeVisible()
})

const progressProfile = (points, reward) => ({
  totalPoints: points, tier: 'Gold', nextTier: 'Platinum', pointsToNextTier: 1000 - points,
  platforms: [
    { platform: 'tiktok_shop', connectionId: 9, shopName: 'TT', currentTier: 'Gold', nextTier: 'Platinum', pointsToNextTier: 1000 - points, milestones: [
      { campaignId: 31, name: 'Gold', requiredPoints: 500, discountPercent: 10, reached: true, availableQuantity: 5, reward },
      { campaignId: 32, name: 'Platinum', requiredPoints: 1000, discountPercent: 20, reached: false, availableQuantity: 5, reward: null },
      { campaignId: 33, name: 'Diamond', requiredPoints: 1500, discountPercent: 30, reached: false, availableQuantity: 5, reward: null },
    ] },
    { platform: 'shopee', connectionId: 10, shopName: 'SP', currentTier: null, nextTier: 'Bạc', pointsToNextTier: 800 - points, milestones: [
      { campaignId: 41, name: 'Bạc', requiredPoints: 800, discountPercent: 5, reached: false, availableQuantity: 5, reward: null },
    ] },
  ],
})

test('customer sees tier progress per marketplace and gets a voucher for a reached tier', async ({ page }) => {
  let reward = null
  await prepare(page, 'CUSTOMER', {
    ['GET ' + base + '/me']: route => ok(route, progressProfile(620, reward)),
    ['GET ' + base + '/campaigns']: route => ok(route, []),
    ['GET ' + base + '/me/vouchers']: route => ok(route, []),
    ['POST ' + base + '/me/reward-requests']: route => {
      expect(route.request().postDataJSON()).toEqual({ campaignId: 31, idempotencyKey: expect.any(String) })
      reward = { requestId: 7, status: 'issued', code: 'GOLD10' }
      return ok(route, { id: 7, status: 'pending' })
    },
    ['POST ' + base + '/claims']: route => route.fulfill({ status: 400, json: { success: false, code: 'ORDER_NOT_ELIGIBLE_YET',
      message: 'Order has not reached the 15-day eligibility date yet (eligible from 2026-12-09)' } }),
  })
  await page.goto('/customer/loyalty')
  await expect(page.getByText('620', { exact: true }).first()).toBeVisible()
  const bar = page.getByRole('progressbar')
  await expect(bar).toHaveAttribute('aria-valuenow', '620')
  await expect(bar).toHaveAttribute('aria-valuemax', '1500')
  await expect(page.getByText('380 more points to Platinum on TikTok Shop.')).toBeVisible()
  await page.getByRole('button', { name: 'Get voucher' }).click()
  await expect(page.getByText('GOLD10')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Choose marketplace', exact: true }).locator('img')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy code', exact: true })).toHaveText('')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Copy code', exact: true }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('GOLD10')
  await page.setViewportSize({ width: 1366, height: 768 })
  await expect(page.getByRole('tabpanel', { name: 'Vouchers & rewards', exact: true })).toHaveCSS('overflow-y', 'visible')
  const collection = page.getByRole('heading', { name: 'Membership card collection', exact: true }).locator('..')
  const ratios = await collection.locator('[aria-label$="membership card"]').evaluateAll(cards => cards.map(card => { const r = card.getBoundingClientRect(); return r.width / r.height }))
  for (const ratio of ratios) expect(ratio).toBeCloseTo(1.65, 1)
  await page.screenshot({ path: 'artifacts/customer-design-B-voucher-copy.png', fullPage: true })
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/customer-design-B-mobile.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByRole('button', { name: 'Get voucher' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Choose marketplace', exact: true }).click()
  await page.getByRole('option', { name: 'Shopee', exact: true }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '800')
  await expect(page.getByText('Locked')).toBeVisible()
  await page.getByLabel('Order number').fill('5760000000000000001')
  await page.getByRole('combobox', { name: 'Choose marketplace', exact: true }).click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  await page.getByRole('button', { name: 'Claim points' }).click()
  await expect(page.getByRole('alert')).toHaveText('Points can be claimed 15 days after the order is completed, from 09/12/2026.')
})

const batch = (title, percent, free = 20) => ({ title, discountType: 'PERCENT_OFF', discountValue: percent, ongoingCodes: 20, freeCodes: free, endTime: '2026-12-31T00:00:00Z' })
const tiktokBatches = [batch('Loyalty Gold 10%', 10, 18), batch('Loyalty Gold 15%', 15), batch('Loyalty Platinum 20%', 20), batch('Loyalty Diamond 30%', 30)]

async function tierSetupPage(page, onSave) {
  const setup = [{ connectionId: 9, platform: 'tiktok_shop', shopName: 'Test Shop', provisioningMode: 'import', tiers: [],
    suggested: [{ name: 'Gold', requiredPoints: 500, discountPercent: 10 }, { name: 'Platinum', requiredPoints: 1000, discountPercent: 20 }, { name: 'Diamond', requiredPoints: 1500, discountPercent: 30 }] }]
  let saved
  await prepare(page, 'TENANT_MANAGER', {
    ['GET ' + base + '/tiers']: route => ok(route, saved ? [{ ...setup[0], tiers: saved.tiers.map((t, i) => ({ ...t, campaignId: 60 + i, quantity: 18, availableQuantity: 18, endsAt: '2026-12-31T00:00:00Z' })) }] : setup),
    ['PUT ' + base + '/tiers']: route => { saved = route.request().postDataJSON(); onSave(saved); return ok(route, {}) },
    ['GET ' + base + '/campaigns']: route => ok(route, []),
    'GET /api/v1/tiktok/vouchers/batches': route => ok(route, tiktokBatches),
    'GET /api/v1/tenants/subscription/status': route => ok(route, null),
  })
  await page.goto('/merchant/vouchers')
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
}

test('tenant manager sets marketplace tiers from the suggestion and links TikTok code batches', async ({ page }) => {
  let body
  await tierSetupPage(page, value => { body = value })
  await page.getByText('Voucher information', { exact: true }).click()
  await expect(page.getByText(/create a code batch in TikTok Seller Center/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh batches' })).toBeEnabled()
  await page.getByRole('button', { name: 'Use suggestion' }).click()
  // the suggestion picks the batch named after the tier that gives the tier's percent
  await expect(page.getByLabel('Tier 1 TikTok code batch')).toHaveAttribute('data-value', 'Loyalty Gold 10%')
  await expect(page.getByLabel('Tier 3 TikTok code batch')).toHaveAttribute('data-value', 'Loyalty Diamond 30%')
  await page.getByLabel('Tier 1 voucher percent').fill('15')
  await chooseTierOption(page, page.getByLabel('Tier 1 TikTok code batch'), 'Loyalty Gold 15%')
  await page.getByRole('button', { name: 'Save tiers' }).click()
  await expect.poll(() => body).toEqual({ connectionId: 9, tiers: [
    { campaignId: null, name: 'Gold', requiredPoints: 500, discountPercent: 15, tiktokBatchTitle: 'Loyalty Gold 15%' },
    { campaignId: null, name: 'Platinum', requiredPoints: 1000, discountPercent: 20, tiktokBatchTitle: 'Loyalty Platinum 20%' },
    { campaignId: null, name: 'Diamond', requiredPoints: 1500, discountPercent: 30, tiktokBatchTitle: 'Loyalty Diamond 30%' },
  ] })
  await expect(page.getByLabel('Tier 1 name')).toHaveValue('Gold')
  await expect(page.getByText('18 / 18', { exact: true }).first()).toBeHidden()
  await page.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).last().click()
  await expect(page.getByText('18 / 18', { exact: true }).first()).toBeVisible()
  await page.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Diamond$/ }) }).click()
  await page.getByRole('button', { name: 'Remove tier 3' }).click()
  await page.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Platinum$/ }) }).click()
  await page.getByLabel('Tier 2 points').fill('500')
  await page.getByRole('button', { name: 'Save tiers' }).click()
  await expect(page.getByRole('alert')).toHaveText('Two tiers cannot need the same points.')
})

test('a TikTok tier is not saved with a batch giving another percent or without a batch', async ({ page }) => {
  let body
  await tierSetupPage(page, value => { body = value })
  await page.getByRole('button', { name: 'Use suggestion' }).click()
  await chooseTierOption(page, page.getByLabel('Tier 2 TikTok code batch'), 'Loyalty Gold 15%')
  await page.getByRole('button', { name: 'Save tiers' }).click()
  await expect(page.getByRole('alert')).toHaveText("TikTok batch 'Loyalty Gold 15%' gives 15%, Platinum needs 20%.")
  await chooseTierOption(page, page.getByLabel('Tier 2 TikTok code batch'), '')
  await page.getByRole('button', { name: 'Save tiers' }).click()
  await expect(page.getByRole('alert')).toHaveText('Choose the TikTok code batch for Platinum.')
  // the percent field only takes whole numbers, so the browser blocks a fractional percent before submit
  await page.getByLabel('Tier 2 voucher percent').fill('12.5')
  await page.getByRole('button', { name: 'Save tiers' }).click()
  expect(await page.getByLabel('Tier 2 voucher percent').evaluate(input => input.validity.stepMismatch)).toBe(true)
  expect(body).toBeUndefined()
})

test('tenant manager configures Shopee tiers with min spend and max discount and creates a Shopee campaign', async ({ page }) => {
  let savedTiers
  let createdCampaign
  await prepare(page, 'TENANT_MANAGER', {
    'GET /api/v1/marketplace-connections/tiktok-shop': route => ok(route, null),
    'GET /api/v1/marketplace-connections/shopee': route => ok(route, { id: 10, status: 'CONNECTED', shopName: 'SmartOmni Flagship' }),
    ['GET ' + base + '/tiers']: route => ok(route, [{
      connectionId: 10, platform: 'shopee', shopName: 'SmartOmni Flagship', provisioningMode: 'api', tiers: [],
      suggested: [{ name: 'Gold', requiredPoints: 500, discountPercent: 10 }],
    }]),
    ['PUT ' + base + '/tiers']: route => { savedTiers = route.request().postDataJSON(); return ok(route, {}) },
    ['GET ' + base + '/campaigns']: route => ok(route, createdCampaign ? [createdCampaign] : []),
    ['POST ' + base + '/campaigns']: route => {
      createdCampaign = { id: 25, platform: 'shopee', shopName: 'SmartOmni Flagship', availableQuantity: 20, ...route.request().postDataJSON() }
      return ok(route, createdCampaign)
    },
  })
  await page.goto('/merchant/vouchers')
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  await page.getByRole('button', { name: 'Use suggestion' }).click()
  await page.getByLabel('Tier 1 min spend').fill('200000')
  await page.getByLabel('Tier 1 max discount').fill('50000')
  await page.getByRole('button', { name: 'Save tiers' }).click()
  await expect.poll(() => savedTiers).toEqual({
    connectionId: 10,
    tiers: [{ campaignId: null, name: 'Gold', requiredPoints: 500, discountPercent: 10, minOrderAmount: 200000, maxDiscountAmount: 50000 }],
  })

  await page.getByRole('button', { name: 'New campaign' }).click()
  await page.getByLabel('Connected shop').selectOption('10')
  await expect(page.getByLabel('Voucher source')).toHaveValue('api')
  await expect(page.getByLabel('Voucher source')).toBeDisabled()
  await page.getByLabel('Campaign name').fill('Shopee VIP')
  await page.getByLabel('Discount (%)').fill('15')
  await page.getByLabel('Min spend (VND, optional)').fill('300000')
  await page.getByLabel('Max discount (VND, optional)').fill('60000')
  await page.getByLabel('Required points').fill('800')
  await page.getByLabel('Voucher quantity').fill('20')
  await page.getByLabel('Starts (local time)').fill('2026-12-01T00:00')
  await page.getByLabel('Ends (local time)').fill('2026-12-31T00:00')
  await page.getByRole('button', { name: 'Save campaign' }).click()
  await expect.poll(() => createdCampaign).toMatchObject({
    connectionId: '10', provisioningMode: 'api', minOrderAmount: 300000, maxDiscountAmount: 60000,
  })
})

test('tenant manager lists, creates, and ends Shopee vouchers on Channels -> Shopee vouchers', async ({ page }) => {
  let list = [{
    voucherId: 501, voucherCode: 'K7M9P', voucherName: 'SmartOmni Gold #req1', rewardType: 2, percentage: 10,
    minBasketPrice: 200000, maxPrice: 50000, usageQuantity: 1, currentUsage: 0,
    endTime: '2026-12-31T00:00:00Z', status: 'ONGOING', privateVoucher: true, smartomniLoyalty: true,
  }]
  let createdPayload
  await prepare(page, 'TENANT_MANAGER', {
    'GET /api/v1/marketplace-connections/shopee/vouchers': route => ok(route, list),
    'POST /api/v1/marketplace-connections/shopee/vouchers': route => {
      createdPayload = route.request().postDataJSON()
      const created = {
        voucherId: 502, voucherCode: createdPayload.voucherCode, voucherName: createdPayload.voucherName,
        rewardType: 2, percentage: createdPayload.percentage, minBasketPrice: createdPayload.minBasketPrice,
        maxPrice: createdPayload.maxPrice, usageQuantity: createdPayload.usageQuantity, currentUsage: 0,
        endTime: createdPayload.endTime, status: 'ONGOING', privateVoucher: false, smartomniLoyalty: false,
      }
      list = [created, ...list]
      return ok(route, created)
    },
    'POST /api/v1/marketplace-connections/shopee/vouchers/501/end': route => {
      list = list.map(v => v.voucherId === 501 ? { ...v, status: 'EXPIRED' } : v)
      return ok(route, list.find(v => v.voucherId === 501))
    },
  })
  await page.goto('/merchant/manager/shopee-vouchers')
  await expect(page.getByText('K7M9P')).toBeVisible()
  await expect(page.getByText('Loyalty (Private)')).toBeVisible()
  await page.getByRole('button', { name: 'New Shopee voucher' }).click()
  await page.getByLabel('Voucher name', { exact: true }).fill('Weekend 15%')
  await page.getByLabel('Voucher code (1–5 alphanumeric)').fill('wkd15')
  await page.getByLabel('Discount (%)').fill('15')
  await page.getByLabel('Max discount (VND, optional)').fill('40000')
  await page.getByLabel('Min spend (VND, optional)').fill('150000')
  await page.getByRole('button', { name: 'Create voucher' }).click()
  await expect.poll(() => createdPayload).toMatchObject({
    voucherCode: 'WKD15', percentage: 15, minBasketPrice: 150000, maxPrice: 40000,
  })
  await expect(page.getByText('WKD15', { exact: true })).toBeVisible()
  await page.getByRole('row', { name: /K7M9P/ }).getByRole('button', { name: 'End' }).click()
  await expect(page.getByRole('row', { name: /K7M9P/ }).getByRole('cell', { name: 'Expired', exact: true })).toBeVisible()
})


test('voucher campaign workspace filters, paginates, and stays within mobile width', async ({ page }) => {
  const campaigns = Array.from({ length: 23 }, (_, index) => ({ ...campaign, id: index + 1, name: `Campaign ${String(index + 1).padStart(2, '0')}`, platform: index % 2 === 0 ? 'shopee' : 'tiktok_shop', status: index < 12 ? 'active' : 'paused' }))
  await prepare(page, 'TENANT_MANAGER', { ['GET ' + base + '/campaigns']: route => ok(route, campaigns) })
  await page.goto('/merchant/vouchers')
  await expect(page.locator('main h1')).toHaveCount(1)
  await expect(page.getByText('Campaign 01', { exact: true })).toBeVisible()
  const pagination = page.getByRole('navigation', { name: 'Campaign pagination' })
  await pagination.getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect(page.getByText('Campaign 11', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Campaign status', exact: true }).click()
  await page.getByRole('option', { name: 'Active', exact: true }).click()
  await expect(pagination.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('combobox', { name: 'Campaign marketplace', exact: true }).click()
  await page.getByRole('option', { name: 'Shopee', exact: true }).click()
  await expect(page.getByText('Campaign 01', { exact: true })).toBeVisible()
  await expect(page.getByText('Campaign 02', { exact: true })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Search campaigns' }).fill('Campaign 02')
  await expect(page.getByText('No campaigns match these filters.')).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search campaigns' }).fill('')
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/voucher-campaign-workspace-${width}.png`, fullPage: true })
  }
})


test('loyalty tiers shows five card designs and separate marketplace columns without saving changes', async ({ page }) => {
  let saves = 0
  const shops = [
    { connectionId: 10, platform: 'shopee', shopName: 'Shopee Store', tiers: [{ campaignId: 80, name: 'Gold', requiredPoints: 500, discountPercent: 10, quantity: 20, availableQuantity: 20 }], suggested: [] },
    { connectionId: 9, platform: 'tiktok_shop', shopName: 'TikTok Store', tiers: [{ campaignId: 81, name: 'Platinum', requiredPoints: 1000, discountPercent: 20, tiktokBatchTitle: 'Loyalty Platinum 20%', quantity: 20, availableQuantity: 20 }], suggested: [] },
  ]
  await prepare(page, 'TENANT_MANAGER', {
    ['GET ' + base + '/campaigns']: route => ok(route, []),
    ['GET ' + base + '/tiers']: route => ok(route, shops),
    ['PUT ' + base + '/tiers']: route => { saves += 1; return ok(route, {}) },
    'GET /api/v1/tiktok/vouchers/batches': route => ok(route, tiktokBatches),
  })
  await page.goto('/merchant/vouchers')
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  const collection = page.getByRole('region', { name: 'Membership card collection' })
  for (const name of ['Silver', 'Gold', 'Platinum', 'Diamond', 'Elite']) {
    await expect(collection.getByRole('img', { name: `${name} membership card`, exact: true })).toBeVisible()
  }
  const shopee = page.getByRole('region', { name: 'Shopee loyalty tiers', exact: true })
  const tiktok = page.getByRole('region', { name: 'TikTok Shop loyalty tiers', exact: true })
  await expect(shopee.getByLabel('Tier 1 name')).toBeHidden()
  await shopee.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).last().click()
  await expect(shopee.getByLabel('Tier 1 name')).toBeVisible()
  await expect(shopee.getByLabel('Tier 1 name')).toHaveValue('Gold')
  await shopee.getByLabel('Tier 1 points', { exact: true }).fill('750')
  await shopee.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).last().click()
  await shopee.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).last().click()
  await expect(shopee.getByLabel('Tier 1 points', { exact: true })).toHaveValue('750')
  await shopee.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).last().click()
  await expect(tiktok.getByLabel('Tier 1 name')).toHaveValue('Platinum')
  await expect(tiktok.getByRole('button', { name: 'Refresh batches' })).toBeEnabled()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/loyalty-tier-cards-${width}.png`, fullPage: true })
  }
  expect(saves).toBe(0)
})


test('membership card customizer previews, cancels, saves locally and restores defaults', async ({ page }) => {
  const shops = [{ connectionId: 10, platform: 'shopee', shopName: 'Shopee Store', tiers: [{ campaignId: 80, name: 'Gold', requiredPoints: 500, discountPercent: 10 }], suggested: [] }]
  await prepare(page, 'TENANT_MANAGER', {
    ['GET ' + base + '/campaigns']: route => ok(route, []),
    ['GET ' + base + '/tiers']: route => ok(route, shops),
  })
  await page.goto('/merchant/vouchers')
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  const collection = page.getByRole('region', { name: 'Membership card collection' })
  await expect(collection.getByRole('img')).toHaveCount(5)
  await collection.getByRole('button', { name: 'Customize Gold card', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Card display name').fill('Golden Circle')
  await dialog.getByRole('radio', { name: 'Purple', exact: true }).check()
  await expect(dialog.getByRole('img', { name: 'Golden Circle membership card' })).toBeVisible()
  const draftColor = await dialog.getByRole('img').evaluate(el => getComputedStyle(el).backgroundImage)
  expect(draftColor).toContain('118, 81, 187')
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(async () => {
      const box = await dialog.boundingBox()
      return box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 900
    }).toBe(true)
    await page.screenshot({ path: `artifacts/membership-card-editor-${width}.png` })
  }
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(collection.getByRole('img', { name: 'Gold membership card', exact: true })).toBeVisible()
  await collection.getByRole('button', { name: 'Edit Gold card', exact: true }).click()
  await expect(dialog.getByLabel('Card display name')).toHaveValue('Gold')
  await dialog.getByLabel('Card display name').fill('Golden Circle')
  await dialog.getByRole('radio', { name: 'Purple', exact: true }).check()
  await dialog.getByRole('button', { name: 'Save design', exact: true }).click()
  await expect(collection.getByRole('img', { name: 'Golden Circle membership card' })).toBeVisible()
  const shopee = page.getByRole('region', { name: 'Shopee loyalty tiers', exact: true })
  await expect(shopee.getByLabel('Tier 1 name')).toHaveValue('Gold')
  await page.reload()
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  await expect(collection.getByRole('img', { name: 'Golden Circle membership card' })).toBeVisible()
  await collection.getByRole('button', { name: 'Edit Gold card', exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'Purple', exact: true })).toBeChecked()
  await dialog.getByRole('button', { name: 'Reset design', exact: true }).click()
  await expect(dialog.getByLabel('Card display name')).toHaveValue('Gold')
  await dialog.getByRole('button', { name: 'Save design', exact: true }).click()
  await expect(collection.getByRole('img', { name: 'Gold membership card', exact: true })).toBeVisible()
})


test('merchant creates, assigns, edits and deletes a custom card without changing the tier API contract', async ({ page }) => {
  let payload
  const shop = { connectionId: 10, platform: 'shopee', shopName: 'Shopee Store', tiers: [{ campaignId: 80, name: 'Gold', requiredPoints: 500, discountPercent: 10 }], suggested: [] }
  await prepare(page, 'TENANT_MANAGER', {
    ['GET ' + base + '/campaigns']: route => ok(route, []),
    ['GET ' + base + '/tiers']: route => ok(route, [shop]),
    ['PUT ' + base + '/tiers']: route => { payload = route.request().postDataJSON(); return ok(route, {}) },
  })
  await page.goto('/merchant/vouchers')
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  const collection = page.getByRole('region', { name: 'Membership card collection' })
  const dialog = page.getByRole('dialog')
  await collection.getByRole('button', { name: 'Create card', exact: true }).click()
  await expect(dialog).toHaveCSS('border-radius', '0px')
  await dialog.getByLabel('Card display name').fill('Gold')
  await dialog.getByRole('button', { name: 'Create card', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('A card with this name already exists.')
  await dialog.getByLabel('Card display name').fill('Ruby Club')
  await dialog.getByRole('radio', { name: 'Red', exact: true }).check()
  await dialog.getByRole('button', { name: 'Heart', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Heart', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Create card', exact: true }).click()
  await expect(collection.getByRole('img')).toHaveCount(6)
  const positions = await collection.getByRole('img').evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top))
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1)
  const left = collection.getByRole('button', { name: 'Scroll cards left', exact: true })
  const right = collection.getByRole('button', { name: 'Scroll cards right', exact: true })
  await expect(left).toBeEnabled()
  await left.click()
  await expect(right).toBeEnabled()
  await right.click()
  await expect(left).toBeEnabled()
  await expect(collection.getByRole('img', { name: 'Ruby Club membership card' })).toBeVisible()
  const shopee = page.getByRole('region', { name: 'Shopee loyalty tiers', exact: true })
  await shopee.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).click()
  const selector = shopee.getByLabel('Tier 1 card design', { exact: true })
  await chooseTierOption(page, selector, 'Ruby Club')
  await shopee.getByRole('button', { name: 'Save tiers', exact: true }).click()
  await expect.poll(() => payload).toEqual({ connectionId: 10, tiers: [{ campaignId: 80, name: 'Gold', requiredPoints: 500, discountPercent: 10 }] })
  await page.reload()
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  await shopee.locator('summary').filter({ has: page.locator('strong').filter({ hasText: /^Gold$/ }) }).click()
  await expect(selector).toContainText('Ruby Club')
  await collection.getByRole('button', { name: 'Edit Ruby Club card', exact: true }).click()
  await expect(dialog).toHaveCSS('border-radius', '0px')
  await expect(dialog.getByRole('button', { name: 'Heart', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByLabel('Card display name').fill('Ruby Premium')
  await dialog.getByRole('button', { name: 'Rocket', exact: true }).click()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(async () => { const box = await dialog.boundingBox(); return box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 900 }).toBe(true)
    await page.screenshot({ path: `artifacts/custom-card-form-${width}.png` })
  }
  await dialog.getByRole('button', { name: 'Save design', exact: true }).click()
  await expect(selector).toContainText('Ruby Premium')
  await collection.getByRole('button', { name: 'Edit Ruby Premium card', exact: true }).click()
  await dialog.getByRole('button', { name: 'Delete card', exact: true }).click()
  await expect(collection.getByRole('img')).toHaveCount(5)
  await expect(selector).toHaveAttribute('data-value', '__empty__')
  await page.reload()
  await page.getByRole('tab', { name: 'Loyalty tiers', exact: true }).click()
  await expect(collection.getByRole('img')).toHaveCount(5)
})


test('tier dropdown uses the shared popup and card arrows flank the collection', async ({ page }) => {
  await tierSetupPage(page, () => {})
  await page.getByRole('button', { name: 'Use suggestion' }).click()
  const collection = page.getByRole('region', { name: 'Membership card collection' })
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    const cards = collection.getByRole('img')
    const left = collection.getByRole('button', { name: 'Scroll cards left' })
    const right = collection.getByRole('button', { name: 'Scroll cards right' })
    await expect.poll(async () => {
      const [a, b, c] = await Promise.all([left.boundingBox(), cards.first().boundingBox(), right.boundingBox()])
      return a.x + a.width <= b.x + 1 && c.x > a.x + a.width
    }).toBe(true)
    const trigger = page.getByLabel('Tier 1 TikTok code batch')
    await trigger.click()
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.screenshot({ path: `artifacts/tier-dropdown-soft-${width}.png` })
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})


test('Shopee voucher workspace filters, paginates and opens a square creation form', async ({ page }) => {
  const vouchers = Array.from({ length: 23 }, (_, index) => ({ voucherId: index + 1, voucherName: `Shopee offer ${String(index + 1).padStart(2, '0')}`, voucherCode: `S${index + 1}`, rewardType: 2, percentage: 10, currentUsage: 2, usageQuantity: 50, status: 'ONGOING', endTime: '2027-01-01T00:00:00Z' }))
  await prepare(page, 'TENANT_MANAGER', { 'GET /api/v1/marketplace-connections/shopee/vouchers': route => ok(route, new URL(route.request().url()).searchParams.get('status') === 'expired' ? [] : vouchers) })
  await page.goto('/merchant/manager/shopee-vouchers')
  await expect(page.locator('main h1')).toHaveCount(1)
  const table = page.getByRole('table', { name: 'Shopee vouchers', exact: true })
  await expect(table.getByRole('row')).toHaveCount(11)
  await page.getByRole('navigation', { name: 'Shopee voucher pagination' }).getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect(table).toContainText('Shopee offer 11')
  await page.getByRole('searchbox', { name: 'Search voucher name or code...' }).fill('offer 23')
  await expect(table).toContainText('Shopee offer 23')
  await page.getByRole('searchbox', { name: 'Search voucher name or code...' }).fill('')
  await page.getByRole('combobox', { name: 'Filter voucher status' }).click()
  await page.getByRole('option', { name: 'Expired', exact: true }).click()
  await expect(table).toContainText('No Shopee vouchers found.')
  await page.getByRole('combobox', { name: 'Filter voucher status' }).click()
  await page.getByRole('option', { name: 'All statuses', exact: true }).click()
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/shopee-vouchers-redesign-${width}.png`, fullPage: true })
  }
  await page.getByRole('button', { name: 'New Shopee voucher' }).click()
  await expect(page.getByRole('dialog')).toHaveCSS('border-radius', '0px')
  await page.getByLabel('Voucher name', { exact: true }).fill('Unsubmitted')
  await page.getByRole('button', { name: 'Close voucher form' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})


test('TikTok voucher workspace filters and syncs through the existing endpoint', async ({ page }) => {
  let syncs = 0
  const vouchers = Array.from({ length: 22 }, (_, index) => ({ id: index + 1, title: `TikTok offer ${String(index + 1).padStart(2, '0')}`, voucherCode: `T${index + 1}`, discountType: 'PERCENT_OFF', discountValue: 15, redeemedCount: 2, usageLimit: 30, status: index < 15 ? 'ACTIVE' : 'EXPIRED', endTime: '2027-01-01T00:00:00Z' }))
  await prepare(page, 'TENANT_MANAGER', {
    'GET /api/v1/tiktok/vouchers': route => ok(route, vouchers),
    'POST /api/v1/tiktok/vouchers/sync': route => { syncs++; return ok(route, vouchers) },
  })
  await page.goto('/merchant/manager/tiktok-vouchers')
  await expect(page.locator('main h1')).toHaveCount(1)
  const table = page.getByRole('table', { name: 'TikTok vouchers', exact: true })
  await expect(table.getByRole('row')).toHaveCount(11)
  await page.getByRole('combobox', { name: 'TikTok voucher status' }).click()
  await page.getByRole('option', { name: 'Expired', exact: true }).click()
  await expect(table.getByRole('row')).toHaveCount(8)
  await page.getByRole('searchbox', { name: 'Search voucher name or code...' }).fill('offer 22')
  await expect(table).toContainText('TikTok offer 22')
  await page.getByRole('button', { name: 'Sync vouchers', exact: true }).click()
  await expect.poll(() => syncs).toBe(1)
  await expect(page.getByText('22 vouchers synchronized.', { exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search voucher name or code...' }).fill('')
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/tiktok-vouchers-redesign-${width}.png`, fullPage: true })
  }
})


test('merchant voucher requests filter by marketplace and status with shared pagination', async ({ page }) => {
  let reads = 0
  const rows = Array.from({ length: 23 }, (_, index) => ({ id: index + 1, campaignName: `Reward ${String(index + 1).padStart(2, '0')}`, customerId: index + 100, platform: index % 2 ? 'tiktok_shop' : 'shopee', shopName: 'Sample shop', status: index < 10 ? 'pending' : index < 20 ? 'issued' : 'failed', failureReason: index >= 20 ? 'Coupon unavailable' : null, requestedAt: date }))
  await prepare(page, 'TENANT_MANAGER', { ['GET ' + base + '/reward-requests']: route => { reads++; return ok(route, rows) } })
  await page.goto('/merchant/voucher-results')
  await expect(page.locator('main h1')).toHaveCount(1)
  const table = page.getByRole('table', { name: 'Voucher requests', exact: true })
  await expect(table.getByRole('row')).toHaveCount(11)
  await page.getByRole('navigation', { name: 'Voucher request pagination' }).getByRole('button', { name: 'Page 3', exact: true }).click()
  await expect(table.getByText('Coupon unavailable', { exact: true })).toHaveCount(3)
  await page.getByRole('combobox', { name: 'Request status' }).click()
  await page.getByRole('option', { name: 'Failed', exact: true }).click()
  await page.getByRole('combobox', { name: 'Request marketplace' }).click()
  await page.getByRole('option', { name: 'Shopee', exact: true }).click()
  await expect(table.getByRole('row')).toHaveCount(3)
  await page.getByRole('searchbox', { name: 'Search campaign, customer or shop...' }).fill('Reward 23')
  await expect(table).toContainText('Reward 23')
  const before = reads
  await page.getByRole('button', { name: 'Refresh requests', exact: true }).click()
  await expect.poll(() => reads).toBe(before + 1)
  await page.getByRole('searchbox', { name: 'Search campaign, customer or shop...' }).fill('')
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `artifacts/voucher-requests-redesign-${width}.png`, fullPage: true })
  }
})


test('Korean campaign statuses and labels remain localized when switching languages', async ({ page }) => {
  const statuses = ['draft', 'active', 'paused', 'closed']
  await prepare(page, 'TENANT_MANAGER', {
    ['GET ' + base + '/campaigns']: route => ok(route, statuses.map((status, index) => ({ ...campaign, id: 15 + index, name: 'Reward ' + index, status }))),
    'GET /api/v1/marketplace-connections/tiktok-shop': route => ok(route, null),
    'GET /api/v1/marketplace-connections/shopee': route => ok(route, null),
  })
  await page.goto('/merchant/vouchers')
  const language = page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語' })
  await language.click()
  await page.getByRole('option', { name: '한국어', exact: true }).click()
  await expect(page.getByText('진행 중인 캠페인', { exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: '회원 등급', exact: true })).toBeVisible()
  for (const text of ['초안', '진행 중', '일시 중지', '종료']) await expect(page.getByRole('cell', { name: text, exact: true })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/Active 캠페인|Loyalty|의 특징|\.{4}/)
  await page.getByRole('combobox', { name: '캠페인 상태', exact: true }).click()
  for (const text of ['초안', '진행 중', '일시 중지', '종료']) await expect(page.getByRole('option', { name: text, exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '캠페인 수정', exact: true }).first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: '캠페인 수정', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: '캠페인 저장', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '캠페인 양식 닫기', exact: true }).click()
  await page.screenshot({ path: 'artifacts/voucher-campaign-korean.png', fullPage: true })
  await language.click()
  await page.getByRole('option', { name: 'English', exact: true }).click()
  await expect(page.getByText('Active campaigns', { exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Active', exact: true })).toBeVisible()
})


test('voucher, request and profile statuses follow all four languages without changing API values', async ({ page }) => {
  await prepare(page, 'TENANT_MANAGER', {
    'GET /api/v1/tiktok/vouchers': route => ok(route, [{ id: 1, title: 'Reward voucher', voucherCode: 'CODE1', status: 'ONGOING', discountType: 'PERCENT_OFF', discountValue: 10, endTime: '2027-01-01T00:00:00Z' }]),
    ['GET ' + base + '/reward-requests']: route => ok(route, [{ id: 2, campaignName: 'Reward request', platform: 'shopee', customerId: 11, status: 'ISSUED', requestedAt: date }]),
    'GET /api/v1/users/me': route => ok(route, { id: 12, full_name: 'Test manager', email: 'manager@example.test', role: 'MANAGER', status: 'ACTIVE', created_at: date }),
  })
  const languages = [['vi', 'Tiếng Việt'], ['en', 'English'], ['ko', '한국어'], ['ja', '日本語']]
  const cases = [
    ['/merchant/manager/tiktok-vouchers', ['Đang diễn ra', 'Ongoing', '진행 중', '実施中']],
    ['/merchant/voucher-results', ['Đã cấp', 'Issued', '발급됨', '発行済み']],
    ['/merchant/profile', ['Hoạt động', 'Active', '활성', '有効']],
  ]
  for (const [route, labels] of cases) {
    await page.goto(route)
    for (const [index, [, language]] of languages.entries()) {
      await page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語' }).click()
      await page.getByRole('option', { name: language, exact: true }).click()
      const status = route.endsWith('/profile') ? page.getByRole('main').locator('aside').getByText(labels[index], { exact: true }) : page.getByRole('cell', { name: labels[index], exact: true })
      await expect(status).toBeVisible()
    }
  }
})
