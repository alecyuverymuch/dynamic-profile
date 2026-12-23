import { expect, test } from '@playwright/test'
import { openHero } from './helpers'

test.setTimeout(180_000)

test('screenshot of the footer globe', async ({ page }, info) => {
  // reduced motion holds the globe at its fixed angle, so the shot is repeatable
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHero(page, '?still=1')
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  const globe = page.getByRole('img', { name: 'Globe', exact: true })
  await expect(globe).toBeInViewport({ ratio: 1 })
  // round: the grid is square on screen, and no glyph is clipped at its side
  const box = await globe.evaluate(el => ({
    ratio: el.clientWidth / el.clientHeight,
    clipped: el.scrollWidth - el.clientWidth,
  }))
  expect(Math.abs(box.ratio - 1)).toBeLessThan(0.08)
  expect(box.clipped).toBeLessThanOrEqual(0)
  // the panels above the footer fade in as they enter the viewport; until they have, the
  // shot shows empty ground where they are
  for (const id of ['#section-projects', '#section-writing'])
    await expect.poll(() => page.locator(id).evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 }).toBe('1')
  const suffix = info.project.name === 'desktop' ? '' : '-mobile'
  await page.screenshot({ path: `e2e/shots/t11-footer${suffix}.png` })
})

test('the globe turns while on screen', async ({ page }) => {
  await page.goto('http://localhost:5173/?tier=none')
  const globe = page.getByRole('img', { name: 'Rotating globe' })
  await globe.scrollIntoViewIfNeeded()
  const before = await globe.textContent()
  await expect.poll(() => globe.textContent()).not.toBe(before)
})
