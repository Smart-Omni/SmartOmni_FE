import { expect, test } from '@playwright/test'

test('header underline follows the visible landing section', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const navigation = page.getByRole('navigation', { name: 'Main navigation', exact: true })
  await expect(navigation.getByRole('link', { name: 'Product', exact: true })).toHaveAttribute('aria-current', 'location')
  await page.locator('#features').scrollIntoViewIfNeeded()
  await page.evaluate(() => document.getElementById('features').scrollIntoView({ block: 'start', behavior: 'instant' }))
  await expect(navigation.getByRole('link', { name: 'Features', exact: true })).toHaveAttribute('aria-current', 'location')
  await navigation.getByRole('link', { name: 'Pricing', exact: true }).click()
  await expect(navigation.getByRole('link', { name: 'Pricing', exact: true })).toHaveAttribute('aria-current', 'location')
  await expect(navigation.locator('[aria-current="location"]')).toHaveCount(1)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(page.getByRole('navigation', { name: 'Mobile navigation', exact: true }).getByRole('link', { name: 'Pricing', exact: true })).toHaveAttribute('aria-current', 'location')
})

test('landing navigation, CTAs, and dashboard preview work', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One workspace for every sales channel.')
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(navigation.getByRole('link')).toHaveCount(5)
  await expect(navigation.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
  const logoBox = await page.getByRole('link', { name: 'SmartOmni home' }).first().boundingBox()
  const glassBox = await navigation.boundingBox()
  const signInBox = await page.locator('header').getByRole('link', { name: 'Sign in' }).boundingBox()
  expect(logoBox.x + logoBox.width).toBeLessThan(glassBox.x)
  expect(glassBox.x + glassBox.width).toBeLessThan(signInBox.x)
  const showcase = page.locator('section[aria-labelledby="showcase-title"]')
  const previousPreview = showcase.getByRole('button', { name: 'Previous preview' })
  const nextPreview = showcase.getByRole('button', { name: 'Next preview' })
  await expect(showcase.getByRole('tab')).toHaveCount(0)
  await expect(previousPreview).toBeDisabled()
  await expect(showcase.getByText('Preview 01 / 03')).toBeVisible()
  await nextPreview.click()
  await expect(showcase.locator('[aria-roledescription="slide"][aria-hidden="false"]')).toContainText('SP-1042')
  await expect(showcase.getByText('Preview 02 / 03')).toBeVisible()
  await nextPreview.click()
  await expect(showcase.locator('[aria-roledescription="slide"][aria-hidden="false"]')).toContainText('Stock')
  await expect(nextPreview).toBeDisabled()
  await previousPreview.focus()
  await page.keyboard.press('Enter')
  await expect(showcase.getByText('Preview 02 / 03')).toBeVisible()
  await page.getByRole('link', { name: /Try Free Trial/ }).first().click()
  await expect(page).toHaveURL(/\/auth\/register$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How will you use SmartOmni?')
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/auth\/login$/)
  expect(errors).toEqual([])
})

for (const width of [375, 768, 1100, 1440]) {
  test(`responsive layout has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client)
    await expect(page.getByRole('link', { name: /Try Free Trial/ }).first()).toBeVisible()
  })
}

for (const width of [375, 1100, 1280]) {
  test(`visitors can enter the storefront from landing at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await page.goto('/')
    const heroLink = page.getByRole('link', { name: 'Explore store', exact: true })
    await expect(heroLink).toBeInViewport()
    if (width < 1100) await page.getByRole('button', { name: 'Open menu' }).click()
    const navigation = page.getByRole('navigation', { name: width < 1100 ? 'Mobile navigation' : 'Main navigation', exact: true })
    if (width >= 1100) {
      const navBox = await navigation.boundingBox()
      const signInBox = await page.locator('header').getByRole('link', { name: 'Sign in', exact: true }).boundingBox()
      expect(navBox.x + navBox.width).toBeLessThan(signInBox.x)
    }
    await expect(navigation.getByRole('link', { name: 'Storefront', exact: true })).toHaveCount(0)
    if (width < 1100) await page.keyboard.press('Escape')
    await heroLink.click()
    await expect(page).toHaveURL(/\/store\/everyday-studio$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Your space\.\s*Your style\./)
  })
}

test('mobile menu and reduced motion remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const menu = await page.getByRole('dialog').boundingBox()
  expect(menu.x).toBeGreaterThanOrEqual(0)
  expect(menu.x + menu.width).toBeLessThanOrEqual(375)
  await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Features' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/#features$/)
})

test('pricing section flips between Pro and Free plan cards and fits all viewports', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.goto('/')
  const pricing = page.locator('#pricing')
  await pricing.scrollIntoViewIfNeeded()
  await expect(pricing.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()
  await expect(pricing.locator('[data-plan="pro"]')).toHaveAttribute('aria-hidden', 'false')
  await expect(pricing.locator('[data-plan="free"]')).toHaveAttribute('aria-hidden', 'true')
  await expect(pricing.locator('[data-plan="pro"]')).toHaveCSS('border-radius', '24px')
  await expect(pricing.locator('[data-plan="pro"]')).toHaveCSS('background-color', 'rgb(23, 23, 23)')
  await pricing.getByRole('button', { name: 'Show Free plan', exact: true }).click()
  await expect(pricing.getByRole('heading', { name: 'Free', exact: true })).toBeVisible()
  await expect(pricing.locator('[data-plan="free"]')).toHaveAttribute('aria-hidden', 'false')
  await expect(pricing.getByText('Up to 100 SKUs', { exact: true })).toBeVisible()
  await pricing.getByRole('group', { name: 'Choose a plan to preview' }).getByRole('button', { name: 'Pro', exact: true }).click()
  await expect(pricing.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()
  await expect(pricing.getByText('Unlimited SKUs', { exact: true })).toBeVisible()

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(pricing.locator('[data-show-pro]')).toHaveCSS('transition-property', 'none')
  await expect(pricing.locator('[data-plan="pro"]')).toHaveCSS('animation-name', 'none')

  for (const width of [375, 768, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflow, `overflow at ${width}px`).toBe(false)
  }
})

test('pricing card auto-flips every 5 seconds and resets timer on manual interaction', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => localStorage.setItem('smartomni_lang', 'en'))
  await page.goto('/')
  const pricing = page.locator('#pricing')
  await expect(pricing.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()

  await page.clock.runFor(5000)
  await expect(pricing.getByRole('heading', { name: 'Free', exact: true })).toBeVisible()

  await page.clock.runFor(3000)
  await pricing.getByRole('button', { name: 'Show SmartOmni Pro plan', exact: true }).click()
  await expect(pricing.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()

  await page.clock.runFor(3000)
  await expect(pricing.getByRole('heading', { name: 'SmartOmni Pro', exact: true })).toBeVisible()

  await page.clock.runFor(2000)
  await expect(pricing.getByRole('heading', { name: 'Free', exact: true })).toBeVisible()
})

test('scroll-triggered section reveal animates sections into view without layout overflow and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const pageRoot = page.locator('[data-reveal-ready="true"]')
  await expect(pageRoot).toHaveCount(1)

  const featureRow = page.locator('#features [data-reveal="left"]').first()
  await expect(featureRow).toHaveAttribute('data-in-view', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

  await page.locator('#features').scrollIntoViewIfNeeded()
  await expect(featureRow).toHaveAttribute('data-in-view', 'true')
  await expect(featureRow).toHaveCSS('opacity', '1')
  await expect(featureRow).toHaveCSS('transform', 'none')

  for (const width of [375, 768, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `width ${width}`).toBe(true)
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('[data-reveal-ready]')).toHaveCount(0)
})
