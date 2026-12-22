import { test, type Page } from '@playwright/test'
import { institutions } from '../src/content/resume'
import { openHero } from './helpers'

/** Screenshots and a recording of the tiles docking, for the visual checklist. They assert nothing. */
test.setTimeout(300_000)

async function showAt(page: Page, progress: number) {
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(progress * range))
  await page.waitForFunction(
    p => Math.abs(window.__store.getState().explode - p) < 0.005 && window.__explodeShown === window.__store.getState().explode,
    progress,
    { timeout: 60_000 },
  )
  await page.waitForTimeout(200)
}

const STEPS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]

test('docking at each step, and each docked corner', async ({ page }, info) => {
  const tag = info.project.name === 'desktop' ? '' : '-mobile'
  await openHero(page, '?still=1')
  for (const p of STEPS) {
    await showAt(page, p)
    await page.screenshot({ path: `e2e/shots/t9-p${String(Math.round(p * 100)).padStart(3, '0')}${tag}.png` })
  }
  for (const { id } of institutions) {
    await page.locator(`#section-${id}`).evaluate(el => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 40, behavior: 'instant' })
    })
    await page.waitForTimeout(400)
    const box = (await page.locator(`#section-${id}`).boundingBox())!
    const view = page.viewportSize()!
    await page.screenshot({
      path: `e2e/shots/t9-dock-${id}${tag}.png`,
      clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: Math.min(view.width, 560), height: 220 },
    })
  }
})

test('reduced motion and no canvas: docked', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop')
  for (const [name, query, reducedMotion] of [
    ['reduced', '?still=1', 'reduce'],
    ['none', '?tier=none', 'no-preference'],
  ] as const) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion })
    const page = await context.newPage()
    await page.goto('http://localhost:5173/' + query)
    await page.locator('[data-icon]').first().waitFor()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `e2e/shots/t9-${name}-top.png` })
    await page.locator('#section-troutwood').evaluate(el => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 40, behavior: 'instant' })
    })
    // the panels' 200 ms fade runs slowly beside the software-rendered canvas
    await page.waitForTimeout(2500)
    await page.screenshot({ path: `e2e/shots/t9-${name}-docked.png` })
    await context.close()
  }
})

test('recording: slow scroll through the hero and back', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !process.env.RECORD)
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: 'test-results/t9-video', size: { width: 1440, height: 900 } },
  })
  const page = await context.newPage()
  await openHero(page)
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  for (const dir of [1, -1]) {
    for (let i = 0; i <= 100; i++) {
      const p = dir > 0 ? i / 100 : 1 - i / 100
      await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(p * range))
      await page.waitForTimeout(90)
    }
    await page.waitForTimeout(1500)
  }
  const video = page.video()!
  await context.close()
  await video.saveAs('e2e/shots/t9-dock.webm')
})
