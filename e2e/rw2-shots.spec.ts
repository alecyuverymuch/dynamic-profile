import { test } from '@playwright/test'
import { openHero } from './helpers'

/** Screenshots of the social tiles on the hero's outer arc (e2e/shots/rw2-*.png). */
test.setTimeout(300_000)

test('screenshots of the hero social links', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  const shot = (name: string) => page.screenshot({ path: `e2e/shots/rw2-${name}.png` })
  const sizes: [string, number, number][] = mobile
    ? [['pixel7', page.viewportSize()!.width, page.viewportSize()!.height]]
    : [
        ['1440', 1440, 900],
        ['1920', 1920, 1080],
        ['1280', 1280, 720],
        ['390', 390, 844],
      ]
  for (const [tag, width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await openHero(page, '?still=1')
    await page.waitForTimeout(400)
    await shot(`hero-${tag}`)
  }
  if (mobile) return

  // one social link hovered
  await page.setViewportSize({ width: 1440, height: 900 })
  await openHero(page, '?still=1')
  await page.locator('[data-social=linkedin]').hover()
  await page.waitForTimeout(500)
  await shot('hover-linkedin')

  // part way through the explosion
  await page.mouse.move(10, 10)
  for (const at of [0.2, 0.5]) {
    const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
    await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(at * range))
    await page.waitForFunction(
      p => Math.abs(window.__store.getState().explode - p) < 0.005 && window.__explodeShown === window.__store.getState().explode,
      at,
      { timeout: 60_000 },
    )
    await page.waitForTimeout(400)
    await shot(`explode-${at}`)
  }

  // no canvas: desktop and phone
  for (const [tag, width, height] of [
    ['1440', 1440, 900],
    ['390', 390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/?tier=none')
    await page.waitForTimeout(800)
    await shot(`none-${tag}`)
  }
})
