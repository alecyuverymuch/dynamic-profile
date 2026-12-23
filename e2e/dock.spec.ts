import { expect, test, type Page } from '@playwright/test'
import { institutions } from '../src/content/resume'
import { heroPixels } from '../src/scene/layout'
import { openHero } from './helpers'

test.setTimeout(240_000)

const SITE = 'http://localhost:5173/'

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number }

const rectOf = (page: Page, selector: string) =>
  page.evaluate(selector => {
    const r = document.querySelector(selector)!.getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
  }, selector) as Promise<Rect>

const explode = (page: Page) => page.evaluate(() => window.__store.getState().explode)

const inside = (a: Rect, b: Rect, slack = 0.5) =>
  a.left >= b.left - slack && a.top >= b.top - slack && a.right <= b.right + slack && a.bottom <= b.bottom + slack

/** The topmost element under the middle of the tile is the tile (or its logo). */
const onTop = (page: Page, id: string) =>
  page.evaluate(id => {
    const tile = document.querySelector(`[data-icon=${id}]`)!
    const r = tile.getBoundingClientRect()
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!at && tile.contains(at)
  }, id)

/** Waits until the explosion progress has caught up with the scroll position (scroll mode). */
async function caughtUp(page: Page) {
  await page.waitForFunction(
    () => {
      if (document.querySelector('main.sections')?.getAttribute('data-reveal') !== 'scroll') return true
      const hero = document.getElementById('hero')!.getBoundingClientRect()
      const due = Math.min(1, Math.max(0, -hero.top / hero.height))
      return Math.abs(window.__store.getState().explode - due) < 1e-3
    },
    undefined,
    { timeout: 15_000 },
  )
}

/** Scrolls the section's middle to the viewport's middle, and waits for the tiles to follow. */
async function centre(page: Page, id: string) {
  await page.locator(`#section-${id}`).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await caughtUp(page)
  await expect.poll(() => page.locator(`[data-icon=${id}]`).getAttribute('data-dock-state'), { timeout: 15_000 }).toBe('docked')
}

/** Puts the section's top 100 px below the top of the viewport. */
async function topIntoView(page: Page, id: string) {
  await page.locator(`#section-${id}`).evaluate(el => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 100, behavior: 'instant' })
  })
  await caughtUp(page)
  await expect.poll(() => page.locator(`[data-icon=${id}]`).getAttribute('data-dock-state'), { timeout: 15_000 }).toBe('docked')
}

/** Each tile is docked in its own panel: one copy, inside the panel, at its top left, on top and clickable. */
async function expectDocked(page: Page) {
  const corners: { dx: number; dy: number; size: number }[] = []
  for (const { id } of institutions) {
    await centre(page, id)
    await expect(page.locator(`[data-icon=${id}]:visible`)).toHaveCount(1)
    const tile = await rectOf(page, `[data-icon=${id}]`)
    const panel = await rectOf(page, `#section-${id}`)
    expect(inside(tile, panel), `${id} inside its panel`).toBe(true)
    expect(tile.left - panel.left, `${id} near the panel's left`).toBeLessThanOrEqual(80)
    expect(tile.top - panel.top, `${id} near the panel's top`).toBeLessThanOrEqual(80)
    // it fills the dock box
    const dock = await rectOf(page, `[data-dock=${id}]`)
    expect(Math.abs(tile.left - dock.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(tile.top - dock.top)).toBeLessThanOrEqual(1)
    expect(Math.abs(tile.width - dock.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(tile.height - tile.width)).toBeLessThanOrEqual(0.5)
    corners.push({ dx: tile.left - panel.left, dy: tile.top - panel.top, size: tile.width })

    await topIntoView(page, id)
    await expect(page.locator(`[data-icon=${id}]`)).toBeInViewport()
    // it covers none of the panel's text
    const header = await rectOf(page, `#section-${id} .institution__header h2`)
    const t = await rectOf(page, `[data-icon=${id}]`)
    expect(t.right <= header.left || t.bottom <= header.top, `${id} clear of its heading`).toBe(true)
    await expect.poll(() => onTop(page, id), { timeout: 10_000 }).toBe(true)
  }
  // aligned the same way in every panel
  for (const c of corners) {
    expect(Math.abs(c.dx - corners[0].dx)).toBeLessThanOrEqual(1)
    expect(Math.abs(c.dy - corners[0].dy)).toBeLessThanOrEqual(1)
    expect(Math.abs(c.size - corners[0].size)).toBeLessThanOrEqual(1)
  }
}

test('at rest every tile is on its ring slot', async ({ page }) => {
  await openHero(page, '?still=1')
  expect(await explode(page)).toBe(0)
  const view = await page.evaluate(() => ({ width: document.documentElement.clientWidth, height: innerHeight }))
  const at = heroPixels(view)
  for (const [i, { id }] of institutions.entries()) {
    const tile = page.locator(`[data-icon=${id}]`)
    await expect(tile).toHaveAttribute('data-dock-state', 'ring')
    const r = await rectOf(page, `[data-icon=${id}]`)
    expect(Math.abs(r.left + r.width / 2 - at.tiles[i].x)).toBeLessThanOrEqual(2)
    expect(Math.abs(r.top + r.height / 2 - at.tiles[i].y)).toBeLessThanOrEqual(2)
    expect(Math.abs(r.width - at.tileSize)).toBeLessThanOrEqual(2)
    expect(Math.abs(r.height - at.tileSize)).toBeLessThanOrEqual(2)
  }
})

test('each tile docks in its own panel, one copy, and follows a resize', async ({ page }, info) => {
  await openHero(page, '?still=1')
  await expectDocked(page)
  for (const { id, name } of institutions) await expect(page.locator(`[data-icon=${id}]`)).toHaveAttribute('aria-label', `Go to ${name}`)

  if (info.project.name !== 'desktop') return
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(390)
  for (const { id } of institutions) {
    await centre(page, id)
    await expect
      .poll(async () => inside(await rectOf(page, `[data-icon=${id}]`), await rectOf(page, `#section-${id}`)), { timeout: 10_000 })
      .toBe(true)
    await expect(page.locator(`[data-icon=${id}]:visible`)).toHaveCount(1)
  }
})

test('a docked tile moves with its panel when a panel above it grows', async ({ page }) => {
  await openHero(page, '?still=1')
  await topIntoView(page, 'troutwood')
  await page.locator('#section-accenture').evaluate(el => {
    const more = el.appendChild(document.createElement('div'))
    more.style.height = '120px'
  })
  await expect
    .poll(async () => {
      const t = await rectOf(page, '[data-icon=troutwood]')
      const d = await rectOf(page, '[data-dock=troutwood]')
      return Math.abs(t.top - d.top) + Math.abs(t.left - d.left)
    }, { timeout: 10_000 })
    .toBeLessThanOrEqual(1)
})

test('in flight: one copy, upright, no clicks taken, and on its way', async ({ page }) => {
  await openHero(page, '?still=1')
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  const ring = await rectOf(page, '[data-icon=accenture]')
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(0.8 * range))
  await expect.poll(() => explode(page), { timeout: 10_000 }).toBeCloseTo(0.8, 2)
  const tile = page.locator('[data-icon=accenture]')
  await expect(tile).toHaveAttribute('data-dock-state', 'flight')
  await expect(page.locator('[data-icon=accenture]:visible')).toHaveCount(1)
  const r = await rectOf(page, '[data-icon=accenture]')
  const dock = await rectOf(page, '[data-dock=accenture]')
  // between the ring slot and the dock, nearer the dock than the ring is
  const d = (a: Rect) => Math.hypot(a.left - dock.left, a.top - dock.top)
  expect(d(r)).toBeLessThan(d(ring))
  expect(d(r)).toBeGreaterThan(1)
  // upright: a square box, the size between the ring's and the dock's
  expect(Math.abs(r.width - r.height)).toBeLessThanOrEqual(0.5)
  expect(r.width).toBeLessThanOrEqual(Math.max(ring.width, dock.width) + 0.5)
  expect(r.width).toBeGreaterThanOrEqual(Math.min(ring.width, dock.width) - 0.5)
  expect(await tile.evaluate(el => getComputedStyle(el).pointerEvents)).toBe('none')
  expect(await onTop(page, 'accenture')).toBe(false)
  // the summary line has gone; the tiles are still here
  await expect(page.locator('.hero-stage')).toHaveAttribute('inert', '')
  await expect(page.locator('button.icon-tile:visible')).toHaveCount(5)
})

test('the social links leave with the summary, never under a flying tile, and never dock', async ({ page }) => {
  await openHero(page, '?still=1')
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  // through the summary's whole exit, in small steps: while the arc can be seen, no tile crosses it
  for (let p = 0; p <= 0.3 + 1e-9; p += 0.01) {
    await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(p * range))
    await caughtUp(page)
    const seen = await page.evaluate(() => {
      const stage = document.querySelector('.hero-stage')!
      const box = (el: Element) => el.getBoundingClientRect().toJSON() as DOMRect
      const link = document.querySelector('[data-social]')!
      return {
        // the links are in the summary's own layer: whatever it shows, they show
        inStage: stage.contains(link),
        opacity: getComputedStyle(stage).opacity,
        visible: getComputedStyle(link).visibility === 'visible',
        socials: [...document.querySelectorAll('[data-social]')].map(box),
        tiles: [...document.querySelectorAll('[data-icon]')].map(box),
      }
    })
    const at = `at ${p.toFixed(2)}`
    expect(seen.inStage, at).toBe(true)
    if (!seen.visible || Number(seen.opacity) === 0) continue
    for (const s of seen.socials)
      for (const t of seen.tiles) {
        const hit = s.left < t.right && s.right > t.left && s.top < t.bottom && s.bottom > t.top
        expect(hit, `a tile over a social tile ${at}`).toBe(false)
      }
  }
  await expect(page.locator('.hero-stage')).toHaveAttribute('inert', '')
  await expect(page.locator('[data-social]:visible')).toHaveCount(0)
  // all the way down: every tile docked, no social tile in any panel, none to be seen
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), range + 400)
  await expect.poll(() => explode(page)).toBe(1)
  await expect(page.locator('[data-dock-state=docked]')).toHaveCount(5)
  await expect(page.locator('main [data-social], .section-panel [data-social]')).toHaveCount(0)
  for (const { id } of institutions) {
    await topIntoView(page, id)
    await expect(page.locator('[data-social]:visible')).toHaveCount(0)
  }
  expect(await page.locator('[data-social]').evaluateAll(els => els.every(el => el.closest('.hero-stage') !== null))).toBe(true)
})

test('scrolling back up returns every tile to its ring slot, clickable', async ({ page }) => {
  await openHero(page, '?still=1')
  const before = await page.locator('button.icon-tile').evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON() as DOMRect))
  const range = await page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), range + 400)
  await expect.poll(() => explode(page)).toBe(1)
  await expect(page.locator('[data-dock-state=docked]')).toHaveCount(5)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect.poll(() => explode(page)).toBe(0)
  await expect(page.locator('[data-dock-state=ring]')).toHaveCount(5)
  const after = await page.locator('button.icon-tile').evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON() as DOMRect))
  after.forEach((r, i) => {
    expect(Math.abs(r.x - before[i].x)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.y - before[i].y)).toBeLessThanOrEqual(1)
  })
  expect(await onTop(page, 'cmu')).toBe(true)
})

test('clicking a docked tile goes to its own section', async ({ page }) => {
  await openHero(page, '?still=1')
  await topIntoView(page, 'jci')
  await page.evaluate(() => window.scrollBy({ top: 60, behavior: 'instant' }))
  await page.locator('[data-icon=jci]').click()
  expect(await page.evaluate(() => window.__lastScroll)).toBe('jci')
  await expect.poll(() => page.evaluate(() => document.activeElement === document.querySelector('#section-jci h2'))).toBe(true)
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('tiles switch from ring to dock without flying, and do not light the hover border', async ({ page }) => {
    await openHero(page, '?still=1')
    await expect(page.locator('[data-dock-state=ring]')).toHaveCount(5)
    await expectDocked(page)
    await expect(page.locator('[data-dock-state=flight]')).toHaveCount(0)
    // a docked tile is not hovered, even while the hero is still on screen
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.locator('#section-accenture').evaluate(el => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - innerHeight + 200, behavior: 'instant' })
    })
    await expect(page.locator('[data-icon=accenture]')).toHaveAttribute('data-dock-state', 'docked')
    await page.locator('[data-icon=accenture]').hover()
    expect(await page.evaluate(() => window.__store.getState().hoveredId)).toBe(null)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(page.locator('[data-dock-state=ring]')).toHaveCount(5)
  })

  test('the social links stay on the hero\'s first screen and scroll away with it', async ({ page }) => {
    await openHero(page, '?still=1')
    await expect(page.locator('.hero-stage [data-social]')).toHaveCount(3)
    for (const social of await page.locator('[data-social]').all()) await expect(social).toBeInViewport()
    await topIntoView(page, 'troutwood')
    for (const social of await page.locator('[data-social]').all()) await expect(social).not.toBeInViewport()
    await expect(page.locator('main [data-social]')).toHaveCount(0)
  })
})

test('no canvas: the row tiles dock the same way', async ({ page }) => {
  await page.goto(SITE + '?tier=none')
  await expect(page.locator('[data-hero-tiles] [data-icon]')).toHaveCount(5)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const docked = await page.locator('[data-dock-state=docked]').count()
  // the row keeps its place for a tile that has left it
  const row = await page.locator('[data-hero-tiles] nav').evaluate(el => el.getBoundingClientRect().toJSON() as DOMRect)
  await expectDocked(page)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(page.locator('[data-dock-state=docked]')).toHaveCount(docked)
  const again = await page.locator('[data-hero-tiles] nav').evaluate(el => el.getBoundingClientRect().toJSON() as DOMRect)
  expect(again.width).toBeCloseTo(row.width, 0)
  expect(again.height).toBeCloseTo(row.height, 0)
})
