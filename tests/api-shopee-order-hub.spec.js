import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
})
import { openWorkspacePage } from './helpers/workspace-navigation'

const base = '/api/v1/marketplace-connections/shopee'
const auth = {
  access_token: 'access-test',
  refresh_token: 'refresh-test',
  user_info: { id: 7, email: 'owner@example.test', fullName: 'API Owner', role: 'TENANT_ADMIN', tenant_id: 42, subdomain: 'test-store' },
}
const shop = { id: 88, shopId: '727720655', shopName: 'Shopee Test Shop', shopRegion: 'VN', status: 'CONNECTED', needsReconnect: false }

async function json(route, data, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify({ success: status < 400, data, ...(status >= 400 ? { message: data.message } : {}) }),
  })
}

function makeOrders(nowSec) {
  return [
    {
      orderSn: 'SP-LATER',
      orderStatus: 'READY_TO_SHIP',
      currency: 'VND',
      totalAmount: 200000,
      buyerUsername: 'buyer_later',
      recipientAddress: { name: 'Tran B', phone: '0912345678', fullAddress: '99 Nguyen Hue, District 1, HCMC' },
      items: [
        { itemId: 1, itemName: 'Item One', modelSku: 'SKU-A', modelName: 'Red', quantityPurchased: 1, discountedPrice: 50000 },
        { itemId: 2, itemName: 'Item Two', modelSku: 'SKU-B', modelName: 'Blue', quantityPurchased: 1, discountedPrice: 50000 },
        { itemId: 3, itemName: 'Item Three', modelSku: 'SKU-C', modelName: 'Green', quantityPurchased: 1, discountedPrice: 50000 },
        { itemId: 4, itemName: 'Item Four', modelSku: 'SKU-D', modelName: 'Black', quantityPurchased: 1, discountedPrice: 50000 },
      ],
      shipByDate: nowSec + 36 * 3600,
      createTime: nowSec - 12 * 3600,
      updateTime: nowSec - 10 * 3600,
      shippingCarrier: 'SPX Express',
    },
    {
      orderSn: 'SP-OVERDUE',
      orderStatus: 'READY_TO_SHIP',
      currency: 'VND',
      totalAmount: 490000,
      buyerUsername: 'buyer_urgent',
      recipientAddress: { name: 'Nguyen A', phone: '0903412889', fullAddress: '128 Nguyen Dinh Chieu, Quan 3, TP.HCM' },
      items: [
        { itemId: 1, itemName: 'Item One', modelSku: 'SKU-A', modelName: 'Red', quantityPurchased: 2, discountedPrice: 245000 },
      ],
      shipByDate: nowSec - 2 * 3600,
      createTime: nowSec - 50 * 3600,
      updateTime: nowSec - 49 * 3600,
      shippingCarrier: 'SPX Express',
    },
    {
      orderSn: 'SP-STUCK-TRANSIT',
      orderStatus: 'SHIPPED',
      currency: 'VND',
      totalAmount: 350000,
      buyerUsername: 'buyer_stuck',
      recipientAddress: { name: 'Le C', phone: '0988777666', fullAddress: '12 Le Loi, Quan 1, TP.HCM' },
      items: [
        { itemId: 5, itemName: 'Stuck Item', modelSku: 'SKU-STUCK', modelName: 'Std', quantityPurchased: 1, discountedPrice: 350000 },
      ],
      shipByDate: nowSec - 80 * 3600,
      createTime: nowSec - 120 * 3600,
      updateTime: nowSec - 80 * 3600,
      shippingCarrier: 'Giao Hang Nhanh',
      trackingNo: 'GHN998877',
    },
    {
      orderSn: 'SP-IN-CANCEL',
      orderStatus: 'IN_CANCEL',
      currency: 'VND',
      totalAmount: 199000,
      buyerUsername: 'buyer_cancel',
      recipientAddress: { name: 'Pham D', phone: '0977111222', fullAddress: '45 Ton That Tung, Quan 1, TP.HCM' },
      items: [
        { itemId: 6, itemName: 'Cancel Item', modelSku: 'SKU-CAN', modelName: 'Std', quantityPurchased: 1, discountedPrice: 199000 },
      ],
      shipByDate: nowSec + 10 * 3600,
      createTime: nowSec - 20 * 3600,
      updateTime: nowSec - 2 * 3600,
      cancelReason: 'Khach doi y',
      shippingCarrier: 'SPX Express',
    },
  ]
}

async function setupHub(page, handler = async () => false) {
  const nowSec = Math.floor(Date.now() / 1000)
  const orders = makeOrders(nowSec)
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (await handler(route, path)) return
    if (path === '/api/v1/auth/login') return json(route, auth)
    if (path === '/api/v1/tenants/subscription/status') return json(route, { isPro: false, planName: 'FREE' })
    if (path === '/api/v1/tenants/subscription/invoices') return json(route, [])
    if (path === base) return json(route, shop)
    if (path === base + '/orders/page') return json(route, orders)
    if (path === '/api/v1/orders') throw new Error('SmartOmni local orders source must not be called')
    if (path === '/api/v1/tiktok/orders') return json(route, { orders: [] })
    if (path === '/api/v1/tiktok/cancellations') return json(route, { cancellations: [] })
    if (path === '/api/v1/tiktok/returns') return json(route, { returns: [] })
    throw new Error(`Unexpected API: ${route.request().method()} ${path}`)
  })
}

async function openOrdersHub(page) {
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Testing@123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/merchant\/shops$/)
  await openWorkspacePage(page, 'Orders', 'Orders & shipping')
  await expect(page.getByRole('combobox', { name: 'Order stage', exact: true })).toContainText('All orders')
  await chooseStage(page, /^To prepare/)
}

async function chooseStage(page, name) {
  await page.getByRole('combobox', { name: 'Order stage', exact: true }).click()
  await page.getByRole('option', { name }).click()
}

test('excludes SmartOmni orders, sorts by SLA deadline, formats valid dates, and masks buyer PII', async ({ page }) => {
  await setupHub(page)
  await openOrdersHub(page)

  const sourceSelect = page.getByRole('combobox', { name: 'Order source', exact: true })
  await sourceSelect.click()
  await expect(page.getByRole('option')).toHaveText(['Shopee', 'TikTok Shop'])
  await page.keyboard.press('Escape')

  const tableRows = page.getByRole('list', { name: 'Order list' }).getByRole('listitem')
  await expect(tableRows).toHaveCount(2)
  await expect(tableRows.nth(0)).toContainText('SP-OVERDUE')
  await expect(tableRows.nth(1)).toContainText('SP-LATER')

  // Verify valid 2026+ year formatting (regression check for year 58869 bug)
  const deadlineText = await page.getByRole('region', { name: 'Order details', exact: true }).textContent()
  expect(deadlineText).toMatch(/\d{1,2}\/\d{1,2}\/20\d{2}/)
  expect(deadlineText).not.toContain('58869')

  // Verify PII masking on table
  expect(deadlineText).toContain('090****889')
  expect(deadlineText).not.toContain('0903412889')

  // TikTok channel opens the TikTok order screen
  await sourceSelect.click()
  await page.getByRole('option', { name: 'TikTok Shop', exact: true }).click()
  await page.getByRole('button', { name: 'Sync orders', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: 'Sync TikTok orders' })).toBeVisible()
})

test('shows all items in the selected order panel with masked address', async ({ page }) => {
  await setupHub(page)
  await openOrdersHub(page)

  await page.getByRole('listitem').filter({ hasText: 'SP-LATER' }).getByRole('button').click()
  const dialog = page.getByRole('region', { name: 'Order details', exact: true })
  await expect(dialog).toContainText('Order SP-LATER')
  await expect(dialog).toContainText('091****678')
  await expect(dialog).toContainText('******, District 1, HCMC')
  await expect(dialog).not.toContainText('99 Nguyen Hue')
  await expect(dialog.getByText('Item Four')).toBeVisible()
})

test('aggregates SKUs in Tong hop hang can soan and submits batch shipment', async ({ page }) => {
  const shippedSns = []
  await setupHub(page, async (route, path) => {
    if (path.endsWith('/shipping-parameter')) {
      await json(route, { dropoffBranches: [{ branchId: 101, address: 'Buu cuc Q1' }], pickupAddresses: [] })
      return true
    }
    if (path.endsWith('/ship')) {
      shippedSns.push(path.split('/').slice(-2, -1)[0])
      await json(route, { orderSn: shippedSns[shippedSns.length - 1], status: 'PROCESSED', trackingNumber: 'SPX999' })
      return true
    }
    return false
  })
  await openOrdersHub(page)

  await page.getByRole('button', { name: 'Preparation', exact: true }).click()
  await page.getByRole('menuitem', { name: /Picking list/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('SKU-A')
  // SP-OVERDUE (qty 2) + SP-LATER (qty 1) = 3
  await expect(dialog.locator('tbody tr').first()).toContainText('3')
  await dialog.getByRole('button', { name: /Arrange batch shipment/ }).click()

  await page.getByRole('button', { name: 'Confirm batch shipment' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Arranged shipment for 2 orders on Shopee.')).toBeVisible()
  expect(shippedSns).toEqual(['SP-OVERDUE', 'SP-LATER'])
})

test('highlights stuck orders, handles buyer cancellation, downloads AWB PDF, and shows clamped escrow', async ({ page }) => {
  let cancelOp
  await setupHub(page, async (route, path) => {
    if (path.endsWith('/SP-IN-CANCEL/handle-cancellation')) {
      cancelOp = route.request().postDataJSON()
      await json(route, { orderSn: 'SP-IN-CANCEL', success: true })
      return true
    }
    if (path.endsWith('/SP-STUCK-TRANSIT/shipping-document')) {
      await route.fulfill({ contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\nmock awb') })
      return true
    }
    if (path.endsWith('/SP-STUCK-TRANSIT/escrow')) {
      await json(route, { escrowAmount: -10, buyerTotalAmount: 350000, orderOriginalPrice: 350000, commissionFee: 14000, sellerTransactionFee: 7000 })
      return true
    }
    return false
  })
  await openOrdersHub(page)

  await chooseStage(page, /Stuck \/ Possibly lost/)
  await expect(page.getByRole('list', { name: 'Order list' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('list', { name: 'Order list' }).getByRole('listitem').first()).toContainText('SP-STUCK-TRANSIT')
  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Report to support', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('GHN998877')
  await page.keyboard.press('Escape')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Print label' }).click()
  expect((await download).suggestedFilename()).toBe('AWB-SP-STUCK-TRANSIT.pdf')

  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'View escrow', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('Expected payout')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Expected payout').locator('..')).not.toContainText('-10')
  await page.keyboard.press('Escape')

  await chooseStage(page, /Cancellation requests/)
  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Review cancellation', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm decision' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(cancelOp).toEqual({ operation: 'ACCEPT' })
})

test('PROCESSED order is not marked stuck until seller clicks Hand over', async ({ page }) => {
  const nowSec = Math.floor(Date.now() / 1000)
  let handoverCalls = 0
  await setupHub(page, async (route, path) => {
    if (path === '/api/v1/marketplace-connections/shopee/orders/page') {
      await json(route, [
        {
          orderSn: 'SP-PROCESSED-OLD',
          orderStatus: 'PROCESSED',
          logisticsStatus: 'LOGISTICS_REQUEST_CREATED',
          buyerUsername: 'buyer_proc',
          createTime: nowSec - 72 * 3600,
          updateTime: nowSec - 48 * 3600,
          totalAmount: 250000,
          trackingNo: 'SPX123456',
          shippingCarrier: 'SPX Express',
          items: [{ itemName: 'Áo thun', modelName: 'M', modelSku: 'TEE-M', quantityPurchased: 1, discountedPrice: 250000 }],
        },
        {
          orderSn: 'SP-HANDED-OVER',
          orderStatus: 'PROCESSED',
          logisticsStatus: 'LOGISTICS_HANDED_OVER',
          buyerUsername: 'buyer_handover',
          createTime: nowSec - 10 * 3600,
          updateTime: nowSec - 2 * 3600,
          totalAmount: 180000,
          trackingNo: 'SPX999000',
          shippingCarrier: 'SPX Express',
          items: [{ itemName: 'Quần short', modelName: 'L', modelSku: 'SHORT-L', quantityPurchased: 1, discountedPrice: 180000 }],
        },
      ])
      return true
    }
    if (path.endsWith('/SP-PROCESSED-OLD/handover')) {
      handoverCalls += 1
      await json(route, { orderSn: 'SP-PROCESSED-OLD', handedOver: true })
      return true
    }
    return false
  })
  await openOrdersHub(page)

  // Before clicking Hand over, 48h-old PROCESSED order is NOT counted as stuck
  await chooseStage(page, /Stuck \/ Possibly lost/)
  await expect(page.getByRole('list', { name: 'Order list' }).getByRole('listitem')).toHaveCount(0)

  await chooseStage(page, /Awaiting pickup/)
  await expect(page.getByText('Handed over (awaiting pickup)', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Prepared · Awaiting handover', { exact: true }).first()).toBeVisible()
  const pendingRow = page.getByRole('listitem').filter({ hasText: 'SP-PROCESSED-OLD' })
  await expect(pendingRow.locator('[data-status-tone]')).toHaveAttribute('data-status-tone', 'processing')
  await expect(page.getByRole('listitem').filter({ hasText: 'SP-HANDED-OVER' }).locator('[data-status-tone]')).toHaveAttribute('data-status-tone', 'handover')
  await page.getByRole('listitem').filter({ hasText: 'SP-PROCESSED-OLD' }).getByRole('button').click()
  await page.getByRole('button', { name: 'Hand over', exact: true }).click()

  await expect.poll(() => handoverCalls).toBe(1)
  await expect(pendingRow.locator('[data-status-tone]')).toHaveAttribute('data-status-tone', 'handover')
  await expect(page.getByRole('region', { name: 'Order details', exact: true }).locator('[data-status-tone]')).toHaveAttribute('data-status-tone', 'handover')
})
