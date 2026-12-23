import { test } from '@playwright/test'
import { openHero } from './helpers'

/** Screenshots of each tier for the visual checklist. The `none` shot is in fallback.spec.ts. */
test.setTimeout(180_000)

test('high tier at rest', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?tier=high&still=1')
  test.expect(await page.evaluate(() => window.__store.getState().tier)).toBe('high')
  await test.expect(page.locator('.glass-scene canvas')).toHaveCount(1)
  await page.screenshot({ path: 'e2e/shots/t4-high.png' })
})

test('low tier at rest', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?tier=low&still=1')
  test.expect(await page.evaluate(() => window.__store.getState().tier)).toBe('low')
  await test.expect(page.locator('.glass-scene canvas')).toHaveCount(1)
  await page.screenshot({ path: 'e2e/shots/t4-low.png' })
})

test('low tier on a phone, as detected', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile')
  await openHero(page, '?still=1')
  test.expect(await page.evaluate(() => window.__store.getState().tier)).toBe('low')
  await page.screenshot({ path: 'e2e/shots/t4-low-mobile.png' })
})
