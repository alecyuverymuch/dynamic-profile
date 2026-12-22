import { test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/**
 * Screenshots for the checkpoint fix round (hover border, explosion). They assert
 * nothing. Run with `FX1_SHOTS=1 npx playwright test e2e/fx1-shots.spec.ts --project=desktop`.
 */
test.skip(!process.env.FX1_SHOTS, 'screenshots only; run with FX1_SHOTS=1')
test.setTimeout(300_000)

const RING = { x: 880, y: 0, width: 560, height: 500 }

async function atRest(page: Page) {
  await page.waitForFunction(
    () =>
      window.__pointerAtRest === true &&
      window.__hoverBorder?.resting === true &&
      window.__explodeShown === window.__store.getState().explode &&
      document.getAnimations().length === 0,
    undefined,
    { timeout: 60_000 },
  )
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

async function centreOf(page: Page, id: string) {
  const box = (await page.locator(`[data-icon=${id}]`).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('hover border on each tile', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  for (const id of ['accenture', 'troutwood', 'jci', 'cmu', 'uw']) {
    const c = await centreOf(page, id)
    await page.mouse.move(c.x - 12, c.y - 8)
    await atRest(page)
    await page.screenshot({ path: `e2e/shots/fx1-hover-${id}.png`, clip: RING })
    await page.mouse.move(700, 450)
    await atRest(page)
  }
  const c = await centreOf(page, 'accenture')
  await page.mouse.move(c.x - 12, c.y - 8)
  await atRest(page)
  await page.screenshot({ path: 'e2e/shots/fx1-hover-accenture-full.png' })
})

test('hover border at full tilt', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  await page.locator('[data-icon=cmu]').focus()
  await page.mouse.move(1439, 899)
  await atRest(page)
  await page.screenshot({ path: 'e2e/shots/fx1-hover-tilt.png', clip: RING })
  await page.mouse.move(0, 0)
  await atRest(page)
  await page.screenshot({ path: 'e2e/shots/fx1-hover-tilt-2.png', clip: RING })
})

test('hover border on the low tier', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1&tier=low')
  const c = await centreOf(page, 'troutwood')
  await page.mouse.move(c.x - 12, c.y - 8)
  await atRest(page)
  await page.screenshot({ path: 'e2e/shots/fx1-hover-low.png', clip: RING })
})

async function showAt(page: Page, progress: number) {
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(progress * range))
  await page.waitForFunction(
    p => Math.abs(window.__store.getState().explode - p) < 0.005 && window.__explodeShown === window.__store.getState().explode,
    progress,
    { timeout: 60_000 },
  )
  await page.waitForTimeout(300)
}

test('explosion', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openHero(page, '?still=1')
  await page.mouse.move(720, 450)
  const steps = (process.env.FX1_STEPS ?? '0.15,0.25,0.35,0.5,0.6,0.75,1').split(',').map(Number)
  for (const p of steps) {
    await showAt(page, p)
    await page.screenshot({ path: `e2e/shots/fx1-p${String(Math.round(p * 100)).padStart(3, '0')}.png` })
  }
})
