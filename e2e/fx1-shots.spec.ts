import { test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/**
 * Screenshots for the checkpoint fix round (the explosion). They assert
 * nothing. Run with `FX1_SHOTS=1 npx playwright test e2e/fx1-shots.spec.ts --project=desktop`.
 */
test.skip(!process.env.FX1_SHOTS, 'screenshots only; run with FX1_SHOTS=1')
test.setTimeout(300_000)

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
