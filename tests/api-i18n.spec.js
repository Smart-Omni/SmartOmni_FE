import { test, expect } from '@playwright/test'
import { readFile, readdir } from 'node:fs/promises'

const language = page => page.getByRole('combobox', { name: 'Language / Ngôn ngữ / 언어 / 言語', exact: true }).filter({ visible: true }).first()
async function chooseLanguage(page, lang) {
  await language(page).click()
  await expect(page.getByRole('listbox').locator('svg[viewBox="0 0 60 40"]')).toHaveCount(4)
  await page.getByRole('option', { name: { vi: 'Tiếng Việt', en: 'English', ko: '한국어', ja: '日本語' }[lang], exact: true }).click()
}

const htmlLang = (page, lang) => expect(page.locator('html')).toHaveAttribute('lang', lang)

async function mockWorkspace(page, role = 'TENANT_OWNER') {
  await page.addInitScript(role => {
    localStorage.setItem('smartomni_lang', 'ko')
    sessionStorage.setItem('smartomni.api-session.v1', JSON.stringify({ accessToken: 'access', refreshToken: 'refresh', account: { id: 7, role, backendRole: role === 'TENANT_OWNER' ? 'TENANT_ADMIN' : role, tenantId: 42, tenantName: 'Test Store', name: 'Test User', source: 'api' } }))
  }, role)
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const data = path === '/api/v1/users/me' ? { id: 7, full_name: 'Test User', email: 'test@example.test', phone: '', status: 'ACTIVE' }
      : path.endsWith('/subscription/status') ? { isPro: true, planName: 'PRO' }
        : path === '/api/v1/loyalty/me' ? { totalPoints: 620, tier: 'Gold', platforms: [] }
          : []
    return route.fulfill({ json: { success: true, data } })
  })
}

test('one language choice follows Home, login and registration without resetting form input', async ({ page }) => {
  const dictionaries = []
  const externalTranslations = []
  page.on('request', request => {
    if (request.url().includes('/locales/ko.json')) dictionaries.push(request.url())
    if (/translate\.google|argos|microsofttranslator/.test(request.url())) externalTranslations.push(request.url())
  })
  await page.goto('/')
  await chooseLanguage(page, 'ko')
  await htmlLang(page, 'ko')
  await page.screenshot({ path: 'artifacts/i18n-home-ko.png', fullPage: true })
  await expect(page.getByRole('link', { name: '로그인', exact: true }).filter({ visible: true }).first()).toBeVisible()
  await page.getByRole('link', { name: '로그인', exact: true }).filter({ visible: true }).first().click()
  await expect(page.getByRole('heading', { name: '다시 만나서 반갑습니다.', exact: true })).toBeVisible()
  await page.getByLabel('이메일 주소', { exact: true }).fill('owner@example.test')
  await page.getByLabel('비밀번호', { exact: true }).fill('unsaved-password')
  await chooseLanguage(page, 'ja')
  await htmlLang(page, 'ja')
  await expect(page.getByRole('heading', { name: 'おかえりなさい。', exact: true })).toBeVisible()
  await expect(page.getByLabel('メールアドレス', { exact: true })).toHaveValue('owner@example.test')
  await expect(page.getByLabel('パスワード', { exact: true })).toHaveValue('unsaved-password')
  await page.screenshot({ path: 'artifacts/i18n-login-ja.png', fullPage: true })
  await chooseLanguage(page, 'ko')
  expect(dictionaries).toHaveLength(1)
  await page.locator('a[href="/auth/register"]').click()
  await htmlLang(page, 'ko')
  await expect(page.getByRole('heading', { name: 'SmartOmni를 어떻게 사용하시겠어요?', exact: true })).toBeVisible()
  await page.reload()
  await htmlLang(page, 'ko')
  await expect(language(page)).toHaveAttribute('data-value', 'ko')
  expect(externalTranslations).toEqual([])
})

test('language is synchronized between tabs and can return to Vietnamese and English', async ({ page, context }) => {
  await page.goto('/auth/login')
  const second = await context.newPage()
  await second.goto('/auth/login')
  await chooseLanguage(page, 'ja')
  await expect(second.getByRole('heading', { name: 'おかえりなさい。', exact: true })).toBeVisible()
  await chooseLanguage(second, 'en')
  await expect(page.getByRole('heading', { name: 'Welcome back.', exact: true })).toBeVisible()
  await chooseLanguage(page, 'vi')
  await htmlLang(second, 'vi')
  await expect(second.getByRole('heading', { name: 'Chào mừng trở lại.', exact: true })).toBeVisible()
})

test('a failed language download preserves the current language and entered credentials', async ({ page }) => {
  await page.goto('/auth/login')
  const inputs = page.locator('input')
  await inputs.nth(0).fill('owner@example.test')
  await page.locator('input[type="password"]').fill('unsaved-password')
  await page.route('**/locales/ja.json*', route => route.abort())
  await chooseLanguage(page, 'ja')
  await expect(page.getByRole('alert')).toBeVisible()
  await htmlLang(page, 'vi')
  await expect(language(page)).toHaveAttribute('data-value', 'vi')
  await expect(inputs.nth(0)).toHaveValue('owner@example.test')
  await expect(page.locator('input[type="password"]')).toHaveValue('unsaved-password')
  expect(await page.evaluate(() => localStorage.getItem('smartomni_lang'))).not.toBe('ja')
})

test('existing login validation errors follow language changes without clearing input or calling login', async ({ page }) => {
  let loginCalls = 0
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/v1/auth/login') loginCalls++ })
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'ko'))
  await page.goto('/auth/login')
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  const emailError = page.locator('[id$="-email-error"]')
  const passwordError = page.locator('[id$="-password-error"]')
  const dictionary = async lang => ['vi', 'en'].includes(lang)
    ? (await import('../src/shared/i18n/locales/' + lang + '/auth.js')).default.validation
    : JSON.parse(await readFile('src/shared/i18n/locales/' + lang + '.json', 'utf8')).auth.validation
  for (const lang of ['ko', 'vi', 'en', 'ja']) {
    if (lang !== 'ko') await chooseLanguage(page, lang)
    const text = await dictionary(lang)
    await expect(emailError).toHaveText(text.missing.replace('{field}', text.fields.email))
    await expect(passwordError).toHaveText(text.missing.replace('{field}', text.fields.password))
  }
  await page.locator('input[name="email"]').fill('invalid-email')
  await page.locator('input[name="password"]').fill('keep-this-password')
  for (const lang of ['ko', 'vi']) {
    await chooseLanguage(page, lang)
    await expect(emailError).toHaveText((await dictionary(lang)).invalidEmail)
    await expect(passwordError).toBeEmpty()
    await expect(page.locator('input[name="email"]')).toHaveValue('invalid-email')
    await expect(page.locator('input[name="password"]')).toHaveValue('keep-this-password')
  }
  expect(loginCalls).toBe(0)
})

test('Home fits mobile screens in all four languages', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  for (const lang of ['vi', 'en', 'ko', 'ja']) {
    await page.addInitScript(lang => localStorage.setItem('smartomni_lang', lang), lang)
    await page.goto('/')
    await htmlLang(page, lang)
    await expect(page.locator('h1')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang).toBe(true)
  }
})

test('customer country picker uses correct Korean and Japanese names and retains the selected dial code', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'ko'))
  await page.goto('/auth/register/customer')
  const picker = page.locator('form [role="combobox"]')
  await picker.click()
  await expect(page.getByRole('option')).toHaveText(['베트남+84', '싱가포르+65', '태국+66', '미국+1', '영국+44', '일본+81', '대한민국+82'])
  await page.getByRole('option', { name: /싱가포르/ }).click()
  await expect(picker).toHaveText('+65')
  await chooseLanguage(page, 'ja')
  await picker.click()
  await expect(page.getByRole('option', { name: /日本/ })).toBeVisible()
  await expect(page.getByRole('option').locator('svg[viewBox="0 0 60 40"]')).toHaveCount(7)
  await page.keyboard.press('Escape')
  await expect(picker).toHaveText('+65')
})

test('shared registration validation updates existing errors when switching Korean to Vietnamese', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'ko'))
  await page.goto('/auth/register/manager')
  await page.locator('input[name="fullName"]').focus()
  await page.locator('input[name="fullName"]').press('Tab')
  await chooseLanguage(page, 'vi')
  await expect(page.getByText('Vui lòng nhập họ và tên của bạn.', { exact: true })).toBeVisible()
  await page.locator('input[name="fullName"]').fill('Manager Name')
  await page.locator('input[name="email"]').fill('manager@example.test')
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await expect(page.locator('input[name="confirmPassword"]')).toHaveAttribute('aria-invalid', 'false')
  await page.locator('input[name="password"]').fill('password-one')
  await page.locator('input[name="confirmPassword"]').fill('password-two')
  await page.locator('input[name="confirmPassword"]').press('Tab')
  await expect(page.getByText('Mật khẩu không khớp. Vui lòng nhập cùng một mật khẩu.', { exact: true })).toBeVisible()
  await page.locator('input[name="password"]').fill('password-two')
  await expect(page.locator('input[name="confirmPassword"]')).toHaveAttribute('aria-invalid', 'false')
})

test('tenant settings retain the edited profile when switching Korean to Japanese', async ({ page }) => {
  await mockWorkspace(page)
  await page.goto('/merchant/profile')
  await expect(page.getByRole('heading', { name: '프로필 및 스토어', exact: true })).toBeVisible()
  await page.getByLabel('이름', { exact: true }).fill('Edited Name')
  await chooseLanguage(page, 'ja')
  await expect(page.getByLabel('氏名', { exact: true })).toHaveValue('Edited Name')
  await expect(page.getByRole('heading', { name: 'プロフィール・ショップ', exact: true })).toBeVisible()
  await expect(page.getByText('ショップオーナー', { exact: true })).not.toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('customer navigation, inline labels and status use the same language', async ({ page }) => {
  await mockWorkspace(page, 'CUSTOMER')
  await page.goto('/customer')
  await expect(page.getByRole('heading', { name: '멤버십 및 혜택', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: '내 바우처', exact: true })).toBeVisible()
  await chooseLanguage(page, 'ja')
  await expect(page.getByRole('tab', { name: 'マイクーポン', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'マイプロフィール', exact: true }).click()
  await expect(page.getByLabel('氏名', { exact: true })).toBeVisible()
  await expect(page.locator('[data-status-tone="success"]').filter({ hasText: '有効' })).toBeVisible()
  await page.screenshot({ path: 'artifacts/i18n-customer-profile-ja.png', fullPage: true })
})

test('all Korean and Japanese dictionary keys preserve interpolation variables', async () => {
  const flatten = (value, prefix = '', output = {}) => {
    for (const [key, item] of Object.entries(value)) {
      const path = prefix ? prefix + '.' + key : key
      if (typeof item === 'string') output[path] = item
      else if (item && typeof item === 'object') flatten(item, path, output)
    }
    return output
  }
  const english = {}
  for (const file of await readdir('src/shared/i18n/locales/en')) english[file.slice(0, -3)] = (await import('../src/shared/i18n/locales/en/' + file)).default
  const entries = flatten(english)
  for (const lang of ['ko', 'ja']) {
    const target = flatten(JSON.parse(await readFile('src/shared/i18n/locales/' + lang + '.json', 'utf8')))
    for (const [key, text] of Object.entries(entries)) {
      expect(target[key], lang + ': ' + key).toBeDefined()
      expect((target[key].match(/\{\{\w+\}\}|\{\w+\}/g) || []).sort(), lang + ': ' + key).toEqual((text.match(/\{\{\w+\}\}|\{\w+\}/g) || []).sort())
    }
  }
})


for (const lang of ['ko', 'ja']) {
  test(`all registration paths retain ${lang} on mobile`, async ({ page }) => {
    await page.addInitScript(lang => localStorage.setItem('smartomni_lang', lang), lang)
    await page.setViewportSize({ width: 375, height: 812 })
    for (const route of ['/auth/register', '/auth/register/owner', '/auth/register/customer', '/auth/register/manager']) {
      await page.goto(route)
      await expect(language(page)).toHaveAttribute('data-value', lang)
      await htmlLang(page, lang)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true)
      const content = await page.locator('main').innerText()
      expect(content).not.toMatch(/Đăng ký|Tạo tài khoản|Họ và tên|Mật khẩu/)
    }
    await page.screenshot({ path: 'artifacts/i18n-register-mobile-' + lang + '.png', fullPage: true })
  })
}
