import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

test.setTimeout(180_000)

const toAccenture = async (page: Page) => {
  await page.locator('#section-accenture').evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'start' }))
  await expect.poll(() => page.locator('#section-accenture').evaluate(el => getComputedStyle(el).opacity)).toBe('1')
}

test('screenshots of the resume sections', async ({ page }, info) => {
  const shot = (name: string, fullPage = false) =>
    page.screenshot({ path: `e2e/shots/t8-${info.project.name}-${name}.png`, fullPage })
  await openHero(page, '?still=1')
  await toAccenture(page)
  await page.waitForFunction(() => window.__explodeShown === window.__store.getState().explode, undefined, {
    timeout: 30_000,
  })
  await shot('sections')
  await page.locator('.engagements').evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
  await shot('engagements')
  await page.locator('.engagement__shard').first().click()
  // and the next one holds keyboard focus, to see its ring
  await page.keyboard.press('Tab')
  await shot('expanded')
  await page.locator('#section-jci').evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
  await shot('lower')

  await page.goto('http://localhost:5173/?tier=none')
  await toAccenture(page)
  await shot('none')
})
