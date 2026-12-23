import { expect, test } from '@playwright/test'
import { openHero } from './helpers'

test.setTimeout(180_000)

/** Time for the pointer lerp to settle under the software renderer's low frame rate. */
const SETTLE_MS = 2500

test('hero renders its tier (high on desktop, low on a phone) and is stable when still', async ({ page }, info) => {
  await openHero(page, '?still=1')
  const expected = info.project.name === 'mobile' ? 'low' : 'high'
  expect(await page.evaluate(() => window.__store.getState().tier)).toBe(expected)
  const a = await page.screenshot()
  const b = await page.screenshot()
  expect(Buffer.compare(a, b)).toBe(0)
})

test('rest pose (pointer centred)', async ({ page }) => {
  await openHero(page, '?still=1')
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height / 2)
  // centred pointer: the pane at its rest tilt, the name where the layout put it
  await expect.poll(() => page.evaluate(() => window.__store.getState().pointer)).toEqual({ x: 0, y: 0 })
  await expect.poll(() => page.evaluate(() => (window as { __pointerAtRest?: boolean }).__pointerAtRest)).toBe(true)
  expect(await page.evaluate(() => window.__nameBox)).toBeTruthy()
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: 'e2e/shots/t3r1-rest.png' })
  await page.screenshot({ path: 'e2e/shots/t3r1-name-crop.png', clip: { x: 80, y: 200, width: 900, height: 560 } })
})

test('pointer tilts the pane (reflections slide)', async ({ page }) => {
  await openHero(page, '?still=1')
  // inside this project's viewport: a move off its edge is not delivered
  const { width, height } = page.viewportSize()!
  await page.mouse.move(Math.round(width * 0.07), Math.round(height / 2))
  await page.waitForTimeout(SETTLE_MS)
  const l = await page.screenshot({ path: 'e2e/shots/t3r1-left.png' })
  await page.mouse.move(Math.round(width * 0.93), Math.round(height / 2))
  await page.waitForTimeout(SETTLE_MS)
  const r = await page.screenshot({ path: 'e2e/shots/t3r1-right.png' })
  expect(Buffer.compare(l, r)).not.toBe(0)
})

test('no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await openHero(page, '?still=1')
  await page.waitForTimeout(500)
  expect(errors).toEqual([])
})
