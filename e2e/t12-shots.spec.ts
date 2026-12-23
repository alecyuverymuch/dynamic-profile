import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/**
 * The Task 12 checklist screenshots (e2e/shots/t12-*.png), at the three sizes the brief
 * names. Not a test: it asserts only that each view is ready before it is taken.
 */
test.setTimeout(300_000)

const SIZES = [
  [1440, 900],
  [1920, 1080],
  [390, 844],
] as const

const opacity = (page: Page, selector: string) => page.locator(selector).evaluate(el => getComputedStyle(el).opacity)

async function scrollToHero(page: Page, fraction: number) {
  await page.evaluate(f => {
    window.scrollTo({ top: Math.round(f * document.getElementById('hero')!.offsetHeight), behavior: 'instant' })
  }, fraction)
  await expect.poll(() => page.evaluate(() => window.__store.getState().explode), { timeout: 15_000 }).toBeCloseTo(fraction, 2)
  await expect
    .poll(() => page.evaluate(() => (window as { __explodeShown?: number }).__explodeShown === window.__store.getState().explode), {
      timeout: 30_000,
    })
    .toBe(true)
}

async function scrollToSelector(page: Page, selector: string) {
  await page.locator(selector).evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
  await expect.poll(() => opacity(page, selector), { timeout: 15_000 }).toBe('1')
}

for (const [width, height] of SIZES) {
  test(`checklist shots at ${width}x${height}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'sizes are set here; one project is enough')
    await page.setViewportSize({ width, height })
    const shot = (name: string) => page.screenshot({ path: `e2e/shots/t12-${width}x${height}-${name}.png` })
    await openHero(page, '?still=1')
    await shot('hero')
    await scrollToHero(page, 0.5)
    await shot('explode-050')
    await scrollToSelector(page, '#section-accenture')
    await shot('accenture')
    await scrollToSelector(page, '#section-skills')
    await shot('skills')
    await scrollToSelector(page, '#section-certifications')
    await shot('certifications')
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await expect.poll(() => opacity(page, '#section-writing'), { timeout: 15_000 }).toBe('1')
    await shot('footer')
    await page.goto('/?tier=none')
    await expect(page.locator('#hero img[data-hero-fallback]')).toBeVisible()
    // past the tiles' 200 ms fade
    await page.waitForTimeout(600)
    await shot('none-hero')
  })
}
