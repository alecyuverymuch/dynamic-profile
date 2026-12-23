import { expect, test, type Page } from '@playwright/test'
import { contact } from '../src/content/resume'
import { openHero } from './helpers'

test.setTimeout(180_000)

const toBottom = (page: Page) =>
  page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))

/** The footer's links are on screen, and nothing lies over them; there is no email, phone or PDF. */
async function footerWorks(page: Page) {
  await toBottom(page)
  const footer = page.locator('footer')
  await expect(footer.locator('a[href^="mailto:"], a[href^="tel:"], a[href$=".pdf"], a[download]')).toHaveCount(0)
  for (const name of ['GitHub', 'LinkedIn', 'Medium']) {
    const link = footer.getByRole('link', { name, exact: true })
    await expect(link).toHaveAttribute('href', contact[name.toLowerCase() as 'github' | 'linkedin' | 'medium'])
    await expect(link).toBeInViewport({ ratio: 1 })
    await expect(link).toBeVisible()
    await link.click({ trial: true })
  }
  // the extras above it have been revealed, and take the pointer
  const post = page.locator('#section-writing a').last()
  await post.scrollIntoViewIfNeeded()
  await expect.poll(() => page.locator('#section-writing').evaluate(el => getComputedStyle(el).opacity)).toBe('1')
  await post.click({ trial: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
}

for (const tier of ['high', 'low']) {
  test(`at the bottom of the page the footer and extras can be used, tier ${tier}`, async ({ page }) => {
    await openHero(page, `?still=1&tier=${tier}`)
    await footerWorks(page)
  })
}

test('at the bottom of the page the footer and extras can be used, with no canvas', async ({ page }) => {
  await page.goto('http://localhost:5173/?tier=none')
  await footerWorks(page)
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the footer and extras can be used', async ({ page }) => {
    await openHero(page)
    await footerWorks(page)
  })
})

test('the old resume PDF is no longer served', async ({ request }) => {
  const res = await request.get('http://localhost:5173/resume/alec-yu-resume.pdf')
  expect(res.headers()['content-type'] ?? '').not.toContain('application/pdf')
})

test('the hero links are clear of the name, the summary, the tiles and each other, and reachable', async ({ page }, info) => {
  await openHero(page, '?still=1')
  // the three profiles, and no PDF
  const links = page.locator('#hero a')
  await expect(links).toHaveCount(3)
  await expect(page.locator('#hero').getByRole('link', { name: /download/i })).toHaveCount(0)
  // the tab stops after the five tiles
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  await expect(links.first()).toBeFocused()
  await links.first().blur()
  const sizes =
    info.project.name === 'desktop'
      ? [
          [1440, 900],
          [1920, 1080],
          [1280, 720],
          [1024, 768],
          [390, 844],
          [320, 568],
        ]
      : [[page.viewportSize()!.width, page.viewportSize()!.height]]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    // the layout follows the resize a frame or two later
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            type Box = { left: number; top: number; right: number; bottom: number }
            const hit = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
            const links = [...document.querySelectorAll('#hero a')].map(el => el.getBoundingClientRect())
            const others = [
              window.__nameBox!,
              document.querySelector('[data-hero-summary]')!.getBoundingClientRect(),
              ...[...document.querySelectorAll('[data-icon]')].map(el => el.getBoundingClientRect()),
            ]
            return {
              inside: links.every(a => a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight),
              overlaps: links.flatMap((a, i) => [...others, ...links.slice(i + 1)].filter(b => hit(a, b))).length,
              // 0.8 of a tile: 35 px on the smallest phone, well over WCAG 2.5.8's 24
              small: links.filter(a => a.width < 32 || a.height < 32).length,
            }
          }),
        { message: `${width}x${height}`, timeout: 15_000 },
      )
      .toEqual({ inside: true, overlaps: 0, small: 0 })
    for (let i = 0; i < 3; i++) await links.nth(i).click({ trial: true })
  }
})
