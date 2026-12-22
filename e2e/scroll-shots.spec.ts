import { test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/** Screenshots and a recording of the explosion for the visual checklist. They assert nothing. */
test.setTimeout(300_000)

async function showAt(page: Page, progress: number) {
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(progress * range))
  // the drawn explosion trails the scroll position; wait until it has arrived
  await page.waitForFunction(
    p => Math.abs(window.__store.getState().explode - p) < 0.005 && window.__explodeShown === window.__store.getState().explode,
    progress,
    { timeout: 60_000 },
  )
  await page.waitForTimeout(200)
}

const STEPS: [number, string][] = [
  [0, '000'],
  [0.25, '025'],
  [0.5, '050'],
  [0.75, '075'],
  [1, '100'],
]

test('explosion at 0, .25, .5, .75, 1', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  for (const [p, label] of STEPS) {
    await showAt(page, p)
    await page.screenshot({ path: `e2e/shots/t7-p${label}.png` })
  }
})

test('explosion at .5, low tier', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1&tier=low')
  await showAt(page, 0.5)
  await page.screenshot({ path: 'e2e/shots/t7-p050-low.png' })
})

test('recording: slow scroll through the hero and back', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !process.env.RECORD)
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: 'test-results/t7-video', size: { width: 1440, height: 900 } },
  })
  const page = await context.newPage()
  await openHero(page)
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  await page.mouse.move(720, 450)
  for (const dir of [1, -1]) {
    for (let i = 0; i <= 80; i++) {
      const p = dir > 0 ? i / 80 : 1 - i / 80
      await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(p * range))
      await page.waitForTimeout(100)
    }
    await page.waitForTimeout(1500)
  }
  await page.close()
  await page.video()?.saveAs('e2e/shots/t7-scroll.webm')
  await context.close()
})
