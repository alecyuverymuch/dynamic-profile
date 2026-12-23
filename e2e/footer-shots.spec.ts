import { expect, test } from '@playwright/test'
import { openHero } from './helpers'

test.setTimeout(180_000)

test('screenshots of the hero link, the extras and the footer', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `e2e/shots/t10-${info.project.name}-${name}.png` })
  const settle = () =>
    page.waitForFunction(() => window.__explodeShown === window.__store.getState().explode, undefined, {
      timeout: 30_000,
    })
  const extrasAndFooter = async (prefix: string) => {
    await page.locator('#section-certifications').evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
    await expect.poll(() => page.locator('#section-certifications').evaluate(el => getComputedStyle(el).opacity)).toBe('1')
    await shot(`${prefix}extras`)
    await page.locator('#section-certifications').evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
    await shot(`${prefix}extras-lower`)
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await expect.poll(() => page.locator('#section-writing').evaluate(el => getComputedStyle(el).opacity)).toBe('1')
    await shot(`${prefix}footer`)
  }
  await openHero(page, '?still=1')
  await shot('hero')
  await page.locator('#section-certifications').evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
  await settle()
  await extrasAndFooter('')
  await page.goto('/?tier=none')
  // past the tiles' 200ms fade
  await page.waitForTimeout(600)
  await shot('none-hero')
  await extrasAndFooter('none-')
})
