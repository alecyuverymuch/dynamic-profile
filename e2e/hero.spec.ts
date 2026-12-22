import { expect, test } from '@playwright/test'
import { openHero } from './helpers'

test.setTimeout(180_000)

test('hero renders high tier and is stable when still', async ({ page }) => {
  await openHero(page, '?still=1')
  expect(await page.evaluate(() => window.__store.getState().tier)).toBe('high')
  const a = await page.screenshot()
  const b = await page.screenshot()
  expect(Buffer.compare(a, b)).toBe(0)
})

test('pointer tilts the pane (reflections slide)', async ({ page }) => {
  await openHero(page, '?still=1')
  await page.mouse.move(100, 450)
  await page.waitForTimeout(600)
  const l = await page.screenshot({ path: 'e2e/shots/t3-left.png' })
  await page.mouse.move(1340, 450)
  await page.waitForTimeout(600)
  const r = await page.screenshot({ path: 'e2e/shots/t3-right.png' })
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
