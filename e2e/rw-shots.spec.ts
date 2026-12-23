import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/** Screenshots of the executive-summary sections, hero links and writing (e2e/shots/rw-*.png). */
test.setTimeout(300_000)

/** Brings a panel to the top of the viewport and waits until it is shown and its tile has docked. */
async function to(page: Page, selector: string) {
  await page.locator(selector).evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
  await expect.poll(() => page.locator(selector).evaluate(el => getComputedStyle(el).opacity), { timeout: 20_000 }).toBe('1')
  await page.waitForFunction(() => window.__explodeShown === window.__store.getState().explode, undefined, {
    timeout: 30_000,
  })
  await page.waitForTimeout(400)
}

test('screenshots of the rewrite', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  const shot = (name: string) => page.screenshot({ path: `e2e/shots/rw-${name}.png` })
  const sizes: [string, number, number][] = mobile
    ? [['mobile', page.viewportSize()!.width, page.viewportSize()!.height]]
    : [
        ['desktop', 1440, 900],
        ['1920', 1920, 1080],
        ['390', 390, 844],
      ]
  for (const [tag, width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await openHero(page, '?still=1')
    await shot(`hero-${tag}`)
    if (tag === '1920') continue
    await to(page, '#section-accenture')
    await shot(`accenture-${tag}`)
    // the whole panel, however tall: a taller window, so that nothing is stitched
    const panel = await page.locator('#section-accenture').boundingBox()
    await page.setViewportSize({ width, height: Math.ceil(panel!.height) + 40 })
    await to(page, '#section-accenture')
    await shot(`accenture-whole-${tag}`)
    await page.setViewportSize({ width, height })
    await to(page, '#section-cmu')
    await shot(`cmu-${tag}`)
    await to(page, '#section-writing')
    await shot(`writing-${tag}`)
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await page.waitForTimeout(600)
    await shot(`footer-${tag}`)
  }
  await page.goto('/?tier=none')
  await page.waitForTimeout(600)
  await shot(`hero-none-${mobile ? 'mobile' : '390'}`)
})
