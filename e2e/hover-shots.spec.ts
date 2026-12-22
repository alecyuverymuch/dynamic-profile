import { test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/** Screenshots of the hover border for the visual checklist. They assert nothing. */
test.setTimeout(240_000)

/** Time for the pointer lerp to settle under the software renderer's low frame rate. */
const SETTLE_MS = 2500

/** The ring and its surroundings at 1440x900. */
const RING = { x: 880, y: 0, width: 560, height: 500 }

async function centreOf(page: Page, id: string) {
  const box = (await page.locator(`[data-icon=${id}]`).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `e2e/shots/${name}.png` })
  await page.screenshot({ path: `e2e/shots/${name}-crop.png`, clip: RING })
}

test('hover border, and the same after the pointer moves', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  const c = await centreOf(page, 'accenture')
  await page.mouse.move(c.x - 22, c.y - 14)
  await page.waitForTimeout(SETTLE_MS)
  await shoot(page, 't6-hover-a')
  await page.mouse.move(c.x + 26, c.y + 20)
  await page.waitForTimeout(SETTLE_MS)
  await shoot(page, 't6-hover-b')
})

test('hover border with the pane at full tilt', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  // focus keeps the border up while the pointer is in a corner, where the pane turns furthest
  await page.locator('[data-icon=cmu]').focus()
  await page.mouse.move(1439, 899)
  await page.waitForTimeout(SETTLE_MS)
  await shoot(page, 't6-hover-tilt')
  await page.mouse.move(0, 0)
  await page.waitForTimeout(SETTLE_MS)
  await shoot(page, 't6-hover-tilt-2')
})

test('hover border on the low tier', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1&tier=low')
  const c = await centreOf(page, 'troutwood')
  await page.mouse.move(c.x, c.y)
  await page.waitForTimeout(SETTLE_MS)
  await shoot(page, 't6-hover-low')
})
