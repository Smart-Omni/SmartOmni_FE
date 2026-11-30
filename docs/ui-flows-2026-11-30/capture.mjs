import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

const root = new URL('./', import.meta.url)
const out = root.pathname.replace(/^\/(\w:)/, '$1')
await mkdir(out + 'screenshots', { recursive: true })
const browser = await chromium.launch({ headless: true })
const records = [], checks = []
let page, context, base, mode, failures = [], errors = []
async function start(kind) {
  if (context) await context.close()
  mode = kind; base = 'http://127.0.0.1:' + (kind === 'API' ? '5174' : '5176')
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) failures.push({ path: new URL(r.url()).pathname, status: r.status() }) })
}
async function save() {
  await writeFile(out + 'manifest.json', JSON.stringify({ capturedAt: new Date().toISOString(), frontend: execFileSync('git', ['rev-parse','HEAD'], {encoding:'utf8'}).trim(), backend: 'ae83b09', viewport: '1440 x 1000', records, checks }, null, 2))
}
async function snap(id, route, action) {
  failures = []; errors = []
  try {
    if (route) await page.goto(base + route, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {})
    if (action) await action()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    const file = 'screenshots/' + mode.toLowerCase() + '-' + id + '.png'
    await page.screenshot({ path: out + file, fullPage: true, animations: 'disabled' })
    records.push({ id, mode, file, route: new URL(page.url()).pathname + new URL(page.url()).search, title: await page.title(), headings: await page.locator('h1,h2').allTextContents(), alerts: await page.locator('[role="alert"]').allTextContents(), apiFailures: [...new Map(failures.map(f => [f.path + f.status, f])).values()], errors: [...errors] })
    console.log('CAPTURE', mode, id, records.at(-1).apiFailures.length)
  } catch(e) { checks.push({ id, mode, result:'blocked', detail:e.message.slice(0,350) }); console.log('BLOCKED', mode, id) }
  await save()
}
async function check(id, action) {
  try { await action(); checks.push({id,mode,result:'passed'}) }
  catch(e) { checks.push({id,mode,result:'failed',detail:e.message.slice(0,350)}) }
  await save()
}
async function login(email, password) {
  await page.goto(base + '/auth/login')
  await page.getByLabel('Email address',{exact:true}).fill(email)
  await page.getByLabel('Password',{exact:true}).fill(password)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await page.waitForURL(u => !u.pathname.startsWith('/auth/'),{timeout:20000})
}
try {
  await start('API')
  const health = await fetch('http://127.0.0.1/health')
  checks.push({id:'gateway-health',mode,result:health.ok?'passed':'failed',status:health.status})
  for(const [id,route] of [
    ['landing','/'],['login','/auth/login'],['roles','/auth/register'],['owner-register','/auth/register/owner'],['customer-register','/auth/register/customer'],['forgot','/auth/reset-password'],['reset','/auth/reset-password?token=invalid-documentation-token'],['store-directory','/stores'],['store-guest','/store/local-store'],['verification-unavailable','/customer/verify-email'],
  ]) await snap(id,route)
  await snap('owner-register-mismatch','/auth/register/owner',async()=>{
    await page.getByLabel('Full name',{exact:true}).fill('Documentation Preview')
    await page.getByLabel('Email address',{exact:true}).fill('preview@example.test')
    await page.getByLabel('Password',{exact:true}).fill('Preview@123')
    await page.getByLabel('Confirm password',{exact:true}).fill('Mismatch@123')
    await page.getByRole('button',{name:/Continue/}).click()
  })
  await snap('owner-register-store','/auth/register/owner',async()=>{
    await page.getByLabel('Full name',{exact:true}).fill('Documentation Preview')
    await page.getByLabel('Email address',{exact:true}).fill('preview@example.test')
    await page.getByLabel('Password',{exact:true}).fill('Preview@123')
    await page.getByLabel('Confirm password',{exact:true}).fill('Preview@123')
    await page.getByRole('button',{name:/Continue/}).click()
  })
  await snap('owner-register-review',null,async()=>{
    await page.getByLabel('Store name',{exact:true}).fill('Documentation Preview')
    await page.getByLabel('Subdomain',{exact:true}).fill('documentation-preview-1130')
    await page.getByText('Subdomain is available.',{exact:true}).waitFor({timeout:15000})
    await page.getByRole('button',{name:/Continue|Review/}).click()
  })
  const credentials = JSON.parse(await readFile('artifacts/local-api-credentials.json','utf8'))
  let authenticated = false
  await check('owner-login',async()=>{ await login(credentials.email,credentials.password); authenticated=true })
  if(authenticated) {
    for(const [id,route] of [
      ['shops','/merchant/shops'],['shops-tiktok','/merchant/shops?marketplace=tiktok-shop'],['products','/merchant/manager/products'],['imports','/merchant/manager/imports'],['imports-tiktok','/merchant/manager/imports?marketplace=tiktok-shop'],['orders','/merchant/manager/orders'],['orders-tiktok','/merchant/manager/orders?source=tiktok'],['returns','/merchant/manager/returns'],['returns-tiktok','/merchant/manager/returns?source=tiktok'],['marketplace-vouchers','/merchant/manager/tiktok-vouchers'],['billing','/merchant/billing'],['settlements','/merchant/manager/settlements'],['campaigns','/merchant/vouchers'],['voucher-requests','/merchant/voucher-results'],['sales','/merchant/insights/sales'],['health','/merchant/insights/health'],['ai','/merchant/forecasts'],['calendar','/merchant/insights/sales-calendar'],['settings','/merchant/settings/profile'],['profile','/merchant/profile'],['users','/merchant/users'],['invitations','/merchant/invitations'],['store-preview','/store/local-store'],
    ]) await snap(id,route)
    await snap('campaign-editor','/merchant/vouchers',()=>page.getByRole('button',{name:'New campaign',exact:true}).click())
    await snap('create-user','/merchant/users',()=>page.getByRole('button',{name:'Create user',exact:true}).click())
    await snap('edit-profile','/merchant/profile',()=>page.getByRole('button',{name:'Edit profile',exact:true}).click())
    await snap('password-dialog','/merchant/profile',()=>page.getByRole('button',{name:'Change password',exact:true}).click())
    await check('owner-denied-admin',async()=>{await page.goto(base+'/admin/tenants');await page.waitForURL('**/merchant/shops')})
  } else await snap('login-error',null)
  await start('DEMO')
  await snap('customer-registration','/auth/register/customer')
  await snap('google-not-connected',null,()=>page.getByRole('button',{name:'Continue with Google'}).click())
  await snap('customer-password-mismatch',null,async()=>{
    await page.getByLabel('Full name').fill('Documentation Customer')
    await page.getByLabel('Email address').fill('documentation@example.test')
    await page.getByLabel('Password',{exact:true}).fill('Preview@123')
    await page.getByLabel('Confirm password',{exact:true}).fill('Mismatch@123')
    await page.getByRole('button',{name:'Create account',exact:true}).click()
  })
  await snap('customer-verify-email',null,async()=>{
    await page.getByLabel('Confirm password',{exact:true}).fill('Preview@123')
    await page.getByRole('button',{name:'Create account',exact:true}).click()
    await page.waitForURL('**/customer/verify-email')
  })
  // A separate browser session uses only built-in frontend fixtures.
  await start('DEMO')
  for(const [id,route] of [['store','/store/everyday-studio'],['assistant','/store/everyday-studio/assistant'],['flash-sale','/store/everyday-studio/flash-sale']]) await snap(id,route)
  await page.goto(base+'/store/everyday-studio')
  const href=await page.locator('a[href*="/products/"]').first().getAttribute('href')
  if(href) await snap('product-detail',href)
  await login('customer@smartomni.demo','Demo@123')
  for(const [id,route] of [['customer-membership','/customer'],['customer-claim','/customer/claim'],['customer-history','/customer/history'],['customer-vouchers','/customer/vouchers']]) await snap(id,route)
  await snap('claim-ineligible','/customer/claim',async()=>{
    await page.getByLabel('Order ID',{exact:false}).fill('ESO-1049')
    await page.getByRole('button',{name:'Check eligibility'}).click()
  })
  await start('DEMO'); await login('manager.active@smartomni.demo','Demo@123')
  for(const [id,route] of [['manager-orders','/merchant/manager/orders'],['manager-inventory','/merchant/manager/inventory'],['manager-returns','/merchant/manager/returns'],['manager-costs','/merchant/manager/costs'],['manager-advisor','/merchant/manager/advisor']]) await snap(id,route)
  await check('manager-denied-owner-settings',async()=>{await page.goto(base+'/merchant/settings/profile');await page.waitForTimeout(600);if(await page.getByRole('button',{name:'Save changes',exact:true}).count()) throw new Error('Owner save action visible')})
  await start('DEMO'); await login('admin@smartomni.demo','Demo@123')
  for(const [id,route] of [['admin-tenants','/admin/tenants'],['admin-plans','/admin/plans'],['admin-audit','/admin/audit']]) await snap(id,route)
} finally { await save(); await browser.close() }
