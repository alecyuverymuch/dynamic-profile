import { expect, test, type Page } from '@playwright/test'
import { institutions } from '../src/content/resume'
import { openHero } from './helpers'

test.setTimeout(180_000)

const [accenture] = institutions
const shard = (page: Page) => page.locator('.engagement__shard').first()

/** Whether the pointer, at the middle of the element's top strip, reaches the element or something in it. */
const hittable = (page: Page, selector: string) =>
  page.evaluate(selector => {
    const el = document.querySelector(selector)!
    const r = el.getBoundingClientRect()
    const at = document.elementFromPoint(r.left + r.width / 2, Math.max(r.top, 0) + 20)
    return !!at && el.contains(at)
  }, selector)

const scrollHero = (page: Page, fraction: number) =>
  page.evaluate(f => {
    window.scrollTo({ top: Math.round(f * document.getElementById('hero')!.offsetHeight), behavior: 'instant' })
  }, fraction)

const pointerEvents = (page: Page) => shard(page).evaluate(el => getComputedStyle(el).pointerEvents)

test('a panel the glass still hides takes no pointer input', async ({ page }) => {
  await openHero(page, '?still=1')
  await expect.poll(() => pointerEvents(page)).toBe('none')
  // the panel is on screen but not yet shown
  await scrollHero(page, 0.65)
  await expect.poll(() => page.evaluate(() => window.__store.getState().explode)).toBeCloseTo(0.65, 2)
  expect(await page.locator('#section-accenture').evaluate(el => el.getBoundingClientRect().top < innerHeight)).toBe(true)
  expect(await hittable(page, '#section-accenture')).toBe(false)
  expect(await pointerEvents(page)).toBe('none')
  // shown
  await scrollHero(page, 0.95)
  await expect.poll(() => pointerEvents(page)).toBe('auto')
  await expect.poll(() => hittable(page, '#section-accenture')).toBe(true)
  // and hidden again on the way back
  await scrollHero(page, 0.65)
  await expect.poll(() => pointerEvents(page)).toBe('none')
})

test('the keyboard reaches an engagement from the top of the page, and opens it', async ({ page }) => {
  await openHero(page, '?still=1')
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    if (await shard(page).evaluate(el => el === document.activeElement)) break
  }
  await expect(shard(page)).toBeFocused()
  await expect(shard(page)).toBeInViewport()
  await expect
    .poll(() => page.locator('#section-accenture').evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 })
    .toBe('1')
  await page.keyboard.press('Enter')
  await expect(shard(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText(accenture.engagements![0].bullets[0])).toBeVisible()
  await page.keyboard.press('Space')
  await expect(shard(page)).toHaveAttribute('aria-expanded', 'false')
})

test('closed detail takes no room, and find-in-page can open it', async ({ page }) => {
  await openHero(page, '?still=1')
  const detail = page.locator('.engagement__detail').first()
  await expect(detail).toHaveAttribute('hidden', 'until-found')
  expect(await detail.evaluate(el => el.getBoundingClientRect().height)).toBe(0)
  // what the browser does when a find matches inside
  await detail.evaluate(el => {
    el.dispatchEvent(new Event('beforematch'))
    el.removeAttribute('hidden')
  })
  await expect(shard(page)).toHaveAttribute('aria-expanded', 'true')
})

test('the engagements are all one size, with no text cut off', async ({ page }, info) => {
  await openHero(page, '?still=1')
  const widths = info.project.name === 'desktop' ? [1440, 768, 320] : [page.viewportSize()!.width]
  for (const width of widths) {
    await page.setViewportSize({ width, height: page.viewportSize()!.height })
    const sizes = await page.locator('.engagement__shard').evaluateAll(els =>
      els.map(el => ({
        size: `${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`,
        cut: el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth,
      })),
    )
    expect(sizes).toHaveLength(10)
    expect(new Set(sizes.map(s => s.size)).size, `one size at ${width}`).toBe(1)
    expect(sizes.filter(s => s.cut), `nothing cut at ${width}`).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  }
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a panel not yet in view takes no pointer input', async ({ page }) => {
    await openHero(page)
    // the last panel: the first one touches the fold, which already counts as in view
    const last = page.locator('.section-panel').last()
    const events = () => last.evaluate(el => getComputedStyle(el).pointerEvents)
    expect(await events()).toBe('none')
    await last.scrollIntoViewIfNeeded()
    await expect.poll(events).toBe('auto')
  })
})
