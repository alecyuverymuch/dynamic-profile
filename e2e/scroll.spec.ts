import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

declare global {
  interface Window {
    /** DEV only: shards drawn in the last frame. */
    __visibleShards?: number
    /** DEV only: the explosion progress as last drawn. */
    __explodeShown?: number
    /** DEV only: the canvas's current frame loop. */
    __frameloop?: 'always' | 'demand'
    /** DEV only: the name's opacity as last drawn. */
    __nameOpacity?: number
  }
}

test.setTimeout(180_000)

const BASE = 'http://localhost:5173/'

/** The hero's scroll range in pixels: the trigger runs from its top to its bottom at the top of the viewport. */
const heroRange = (page: Page) => page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)

const explode = (page: Page) => page.evaluate(() => window.__store.getState().explode)

async function scrollToY(page: Page, y: number) {
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y)
}

/** Scrolls to `fraction` of the hero range and waits for `explode` to follow. */
async function scrollHero(page: Page, fraction: number) {
  await scrollToY(page, Math.round(fraction * (await heroRange(page))))
  await expect.poll(() => explode(page), { timeout: 10_000 }).toBeCloseTo(fraction, 1)
}

/** Waits until the drawn explosion has caught up with the scroll position. */
async function settle(page: Page) {
  await page.waitForFunction(() => window.__explodeShown === window.__store.getState().explode, undefined, {
    timeout: 30_000,
  })
}

test('(a) explode follows the hero scroll range: 0, 0.5, 1', async ({ page }) => {
  await openHero(page)
  for (const fraction of [0, 0.5, 1]) {
    await scrollHero(page, fraction)
    expect(Math.abs((await explode(page)) - fraction)).toBeLessThanOrEqual(0.03)
  }
  await settle(page)
  expect(await page.evaluate(() => window.__visibleShards)).toBe(0)
  await expect.poll(() => page.evaluate(() => window.__frameloop)).toBe('demand')
})

test('(b) a reload mid-hero opens in the same state as a fresh load at that position', async ({ page }) => {
  await openHero(page)
  await scrollHero(page, 0.6)
  const before = await page.evaluate(() => window.scrollY)
  await page.reload()
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
  const y = await page.evaluate(() => window.scrollY)
  // the page reopens where it was left
  expect(Math.abs(y - before)).toBeLessThanOrEqual(2)
  const reloaded = await explode(page)
  expect(reloaded).toBeGreaterThan(0.5)
  // drawn where the page is at once, not replayed from 0
  expect(Math.abs((await page.evaluate(() => window.__explodeShown!)) - reloaded)).toBeLessThan(0.03)

  // a fresh load (a plain navigation: nothing is restored), scrolled to the same Y
  await openHero(page)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await scrollToY(page, y)
  await expect.poll(() => explode(page), { timeout: 10_000 }).toBeGreaterThan(0.3)
  expect(Math.abs(reloaded - (await explode(page)))).toBeLessThanOrEqual(0.03)
})

test('(c) a deep link to a section opens with the glass gone', async ({ page }) => {
  await page.goto(BASE + '#section-cmu')
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
  await expect.poll(() => explode(page)).toBe(1)
  await expect.poll(() => page.evaluate(() => window.__visibleShards)).toBe(0)
  await expect.poll(() => page.evaluate(() => window.__frameloop)).toBe('demand')
  await expect(page.locator('#section-cmu')).toBeInViewport()
  await expect(page.locator('.hero-stage')).toHaveAttribute('inert', '')
})

test('a reload of a URL with a fragment opens where the reader was, not at the fragment', async ({ page }) => {
  await page.goto(BASE + '#section-jci')
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
  // a fresh navigation goes to the fragment
  await expect(page.locator('#section-jci h2')).toBeInViewport()
  const atFragment = await page.evaluate(() => window.scrollY)
  await scrollToY(page, 1000)
  expect(Math.abs(atFragment - 1000)).toBeGreaterThan(200)
  await page.reload()
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
  // past the load event and after it, so a late jump to the fragment would show
  await page.waitForTimeout(500)
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - 1000)).toBeLessThanOrEqual(2)
})

test('a malformed fragment does not blank the page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(BASE + '#%E0%A4%A')
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
  await expect(page.locator('#hero')).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(errors).toEqual([])
})

test.describe('(d) reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('no explosion while scrolling the hero; sections fade in once in view', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(String(e)))
    await openHero(page)
    const range = await heroRange(page)
    const seen = new Set<number>()
    for (let i = 0; i <= 8; i++) {
      await scrollToY(page, Math.round((i / 10) * range))
      await page.waitForTimeout(120)
      seen.add(await explode(page))
    }
    expect([...seen]).toEqual([0])

    // a panel well below the fold is hidden until it enters the viewport
    const last = page.locator('.section-panel').last()
    expect(await last.evaluate(el => getComputedStyle(el).opacity)).toBe('0')
    await last.scrollIntoViewIfNeeded()
    await expect.poll(() => last.evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 }).toBe('1')
    // the hero has left the screen by now
    await scrollToY(page, range + 200)
    await expect.poll(() => explode(page)).toBe(1)
    expect(errors).toEqual([])
  })
})

test('(e) scrolling back to the top restores the hero intact', async ({ page }) => {
  await openHero(page)
  const total = await page.evaluate(() => window.__visibleShards)
  expect(total).toBeGreaterThan(50)
  const tile = page.locator('button.icon-tile').first()

  await scrollHero(page, 0.75)
  await expect(page.locator('.hero-stage')).toHaveAttribute('inert', '')
  expect(await page.locator('.hero-stage').evaluate(el => getComputedStyle(el).opacity)).toBe('0')
  // the first section is not shown before 0.7 and is on its way after
  const panelOpacity = () => page.locator('.section-panel').first().evaluate(el => Number(getComputedStyle(el).opacity))
  expect(await panelOpacity()).toBeLessThan(0.5)

  await scrollHero(page, 1)
  await settle(page)
  expect(await panelOpacity()).toBe(1)
  expect(await page.evaluate(() => window.__visibleShards)).toBe(0)

  await scrollHero(page, 0)
  expect(await explode(page)).toBe(0)
  await settle(page)
  expect(await page.evaluate(() => window.__explodeShown)).toBe(0)
  expect(await page.evaluate(() => window.__visibleShards)).toBe(total)
  expect(await page.evaluate(() => window.__frameloop)).toBe('always')
  await expect(page.locator('.hero-stage')).not.toHaveAttribute('inert', '')
  expect(await page.locator('.hero-stage').evaluate(el => getComputedStyle(el).opacity)).toBe('1')
  await expect(tile).toBeVisible()
  await tile.focus()
  await expect(tile).toBeFocused()
})

test('the summary line leaves with the hero, the tiles leave the tab order, and the name is gone before sections show', async ({ page }) => {
  await openHero(page)
  const stage = page.locator('.hero-stage')
  await scrollHero(page, 0.15)
  const mid = Number(await stage.evaluate(el => getComputedStyle(el).opacity))
  expect(mid).toBeGreaterThan(0)
  expect(mid).toBeLessThan(1)
  await scrollHero(page, 0.7)
  await settle(page)
  await expect(stage).toHaveAttribute('inert', '')
  // keyboard: no tile is reachable once the tiles have left the ring (in flight or docked)
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement?.classList.contains('icon-tile') ?? false)).toBe(false)
  expect(await page.locator('button.icon-tile').count()).toBe(5)
  // the name has dimmed out before the first section starts to show
  expect(await page.evaluate(() => window.__nameOpacity)).toBe(0)
})
