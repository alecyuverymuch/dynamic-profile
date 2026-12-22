import { test } from '@playwright/test'
import { openHero } from './helpers'

/** Screenshots of the hero composition for the visual checklist. They assert nothing. */
test.setTimeout(240_000)

/** Time for the pointer lerp to settle under the software renderer's low frame rate. */
const SETTLE_MS = 2500

for (const [width, height] of [
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [768, 1024],
  [390, 844],
]) {
  test(`hero at ${width}x${height}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    await page.setViewportSize({ width, height })
    await openHero(page, '?still=1')
    await page.screenshot({ path: `e2e/shots/t5-${width}x${height}.png` })
  })
}

test('hero at full pointer tilt', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  // the corner that swings the name's side of the pane furthest towards the camera
  await page.mouse.move(1439, 0)
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: 'e2e/shots/t5-1440x900-tilt.png' })
  await page.mouse.move(1439, 899)
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: 'e2e/shots/t5-1440x900-tilt-low.png' })
})
