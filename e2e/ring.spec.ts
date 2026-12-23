import { expect, test, type Page } from '@playwright/test'
import { contact, institutions } from '../src/content/resume'
import { heroPixels } from '../src/scene/layout'
import { openHero } from './helpers'

test.setTimeout(180_000)

type Box = { left: number; top: number; right: number; bottom: number }

const hit = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

async function boxes(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
    }
    return {
      tiles: [...document.querySelectorAll('[data-icon]')].map(box),
      socials: [...document.querySelectorAll('[data-social]')].map(box),
      summary: box(document.querySelector('[data-hero-summary]')!),
      name: window.__nameBox!,
      view: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
    }
  })
}

test('each tile is labelled and asks for its section', async ({ page }) => {
  await openHero(page, '?still=1')
  const tiles = page.locator('[data-icon]')
  await expect(tiles).toHaveCount(5)
  expect(await tiles.evaluateAll(els => els.map(el => el.getAttribute('data-icon')))).toEqual(institutions.map(i => i.id))
  for (const { id, name } of institutions) {
    const tile = page.locator(`[data-icon=${id}]`)
    await expect(tile).toHaveAttribute('aria-label', `Go to ${name}`)
    await tile.click()
    expect(await page.evaluate(() => window.__lastScroll)).toBe(id)
    // the real section's heading is brought to the top of the viewport, and can be read
    const section = page.locator(`#section-${id}`)
    const heading = section.locator('h2')
    await expect(heading).toHaveText(name)
    await expect
      .poll(() => heading.evaluate(el => el.getBoundingClientRect().top), { timeout: 15_000 })
      .toBeLessThan(150)
    expect(await heading.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0)
    await expect.poll(() => section.evaluate(el => Math.abs(el.getBoundingClientRect().top)), { timeout: 15_000 }).toBeLessThan(80)
    await expect.poll(() => section.evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 }).toBe('1')
    // back to the hero, where the tiles are live again, for the next one
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(page.locator('.hero-stage')).not.toHaveAttribute('inert', '')
  }
})

test('keyboard: Accenture is the first tile tabbed to, focus marks it hovered, Enter activates it', async ({ page }) => {
  await openHero(page, '?still=1')
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => document.activeElement?.getAttribute('data-icon') === 'accenture')) break
  }
  await expect(page.locator('[data-icon=accenture]')).toBeFocused()
  expect(await page.evaluate(() => window.__store.getState().hoveredId)).toBe('accenture')
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => window.__store.getState().hoveredId)).toBe('troutwood')
  await page.locator('[data-icon=troutwood]').blur()
  expect(await page.evaluate(() => window.__store.getState().hoveredId)).toBe(null)
  // Enter on a tile goes to its section and hands focus to the section's heading
  await page.locator('[data-icon=accenture]').focus()
  await page.keyboard.press('Enter')
  expect(await page.evaluate(() => window.__lastScroll)).toBe('accenture')
  expect(await page.evaluate(() => document.activeElement === document.querySelector('#section-accenture h2'))).toBe(true)
  // and the heading shows that it has focus
  const ring = await page.locator('#section-accenture h2').evaluate(el => getComputedStyle(el).outlineStyle)
  expect(ring).not.toBe('none')
})

test('resize: tiles, name and summary stay in view and apart', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'resizes the window; one project is enough')
  await openHero(page, '?still=1')
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 568],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [1440, 900],
    [412, 839],
  ]) {
    await page.setViewportSize({ width, height })
    await expect.poll(async () => (await boxes(page)).view).toEqual({ width, height })
    const view = { width, height }
    const inside = (b: Box) => b.left >= 0 && b.top >= 0 && b.right <= view.width && b.bottom <= view.height
    // the layout follows the resize a frame or two later, slower under the software renderer
    const expected = heroPixels(view).impact
    await expect
      .poll(() => page.evaluate(() => Math.round(window.__impact!.x) + ',' + Math.round(window.__impact!.y)), {
        timeout: 15_000,
      })
      .toBe(Math.round(expected.x) + ',' + Math.round(expected.y))
    const { tiles, socials, name, summary } = await boxes(page)
    expect(tiles).toHaveLength(5)
    expect(socials).toHaveLength(3)
    socials.forEach((social, i) => {
      const where = `social ${i} at ${width}x${height}`
      expect(inside(social), `${where} inside`).toBe(true)
      expect(hit(social, name), `${where} clear of the name`).toBe(false)
      expect(hit(social, summary), `${where} clear of the summary`).toBe(false)
      const tile = tiles[0].right - tiles[0].left
      for (const t of tiles) expect(apart(social, t), `${where} a band apart from the tiles`).toBeGreaterThanOrEqual(tile / 2)
      socials.slice(i + 1).forEach(other => expect(hit(social, other)).toBe(false))
      // a size down from the institution tiles
      expect((social.right - social.left) / tile).toBeCloseTo(0.8, 1)
    })
    expect(inside(name), `name inside ${width}x${height}`).toBe(true)
    expect(inside(summary), `summary inside ${width}x${height}`).toBe(true)
    expect(hit(summary, name), `summary clear of the name at ${width}x${height}`).toBe(false)
    tiles.forEach((tile, i) => {
      expect(inside(tile), `tile ${i} inside ${width}x${height}`).toBe(true)
      expect(hit(tile, name), `tile ${i} clear of the name at ${width}x${height}`).toBe(false)
      expect(hit(tile, summary), `tile ${i} clear of the summary at ${width}x${height}`).toBe(false)
      expect(tile.right - tile.left).toBeCloseTo(tiles[0].right - tiles[0].left, 3)
      tiles.slice(i + 1).forEach(other => expect(hit(tile, other)).toBe(false))
    })
  }
})

test('the tiles sit on one even circle around the impact, clockwise from the top', async ({ page }) => {
  await openHero(page, '?still=1')
  const { tiles } = await boxes(page)
  const impact = await page.evaluate(() => window.__impact!)
  const centres = tiles.map(t => [(t.left + t.right) / 2 - impact.x, (t.top + t.bottom) / 2 - impact.y])
  const radii = centres.map(([x, y]) => Math.hypot(x, y))
  radii.forEach(r => expect(Math.abs(r - radii[0])).toBeLessThan(1))
  // first tile straight above the impact, the second to its right
  expect(Math.abs(centres[0][0])).toBeLessThan(1)
  expect(centres[0][1]).toBeLessThan(0)
  expect(centres[1][0]).toBeGreaterThan(0)
  const gaps = centres.map((c, i) => Math.hypot(c[0] - centres[(i + 1) % 5][0], c[1] - centres[(i + 1) % 5][1]))
  gaps.forEach(g => expect(Math.abs(g - gaps[0])).toBeLessThan(1))
})

/** The empty space between two boxes: 0 if they touch or overlap. */
const apart = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom))

test('the social tiles lie on a wide arc under the ring, about its centre, symmetric, a clear band apart', async ({ page }) => {
  await openHero(page, '?still=1')
  const { tiles, socials, name, summary, view } = await boxes(page)
  expect(socials).toHaveLength(3)
  const impact = await page.evaluate(() => window.__impact!)
  const centre = (b: Box) => [(b.left + b.right) / 2 - impact.x, (b.top + b.bottom) / 2 - impact.y]
  const tile = tiles[0].right - tiles[0].left
  const ringRadius = Math.hypot(...centre(tiles[0]))
  const arc = socials.map(centre)
  const radii = arc.map(([x, y]) => Math.hypot(x, y))
  radii.forEach(r => expect(Math.abs(r - radii[0])).toBeLessThan(1))
  // an outer layer: 1.85 to 2.05 times the ring's radius
  expect(radii[0] / ringRadius).toBeGreaterThan(1.84)
  expect(radii[0] / ringRadius).toBeLessThan(2.06)
  // square tiles, 0.8 of an institution tile
  const size = socials[0].right - socials[0].left
  expect(size / tile).toBeCloseTo(0.8, 1)
  expect(Math.abs(socials[0].bottom - socials[0].top - size)).toBeLessThan(0.5)
  // GitHub, LinkedIn, Medium left to right; the middle straight below, the outer two mirrored at 50 and 130 degrees
  expect(Math.abs(arc[1][0])).toBeLessThan(1)
  expect(arc[1][1]).toBeGreaterThan(0)
  expect(Math.abs(arc[0][0] + arc[2][0])).toBeLessThan(1)
  expect(Math.abs(arc[0][1] - arc[2][1])).toBeLessThan(1)
  expect((Math.atan2(arc[0][1], arc[0][0]) * 180) / Math.PI).toBeCloseTo(130, 0)
  for (const s of socials) {
    expect(s.left >= 0 && s.top >= 0 && s.right <= view.width && s.bottom <= view.height).toBe(true)
    expect(hit(s, name)).toBe(false)
    expect(hit(s, summary)).toBe(false)
    // the empty band: at least half a tile of space to every ring tile
    for (const t of tiles) expect(apart(s, t)).toBeGreaterThanOrEqual(tile / 2)
  }
  expect(await page.locator('[data-social]').evaluateAll(els => els.map(el => el.getAttribute('aria-label')))).toEqual(['GitHub', 'LinkedIn', 'Medium'])
})

test('no WebGL: the tiles are a static row under the still image and still work', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind === 'webgl2' || kind === 'webgl' || kind === 'experimental-webgl') return null
      return (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto('http://localhost:5173/')
  const tiles = page.locator('[data-hero-tiles] [data-icon]')
  await expect(tiles).toHaveCount(5)
  const rects = await tiles.evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON() as DOMRect))
  const view = page.viewportSize()!
  rects.forEach(r => {
    expect(r.top).toBeCloseTo(rects[0].top, 3)
    expect(r.left).toBeGreaterThanOrEqual(0)
    expect(r.right).toBeLessThanOrEqual(view.width)
    expect(r.bottom).toBeLessThanOrEqual(view.height)
  })
  for (let i = 1; i < rects.length; i++) expect(rects[i].left).toBeGreaterThanOrEqual(rects[i - 1].right)
  // the social links too, under the summary, in view, at least a tile's width from every tile
  const socials = page.locator('[data-hero-tiles] [data-social]')
  await expect(socials).toHaveCount(3)
  const tile = rects[0].width
  const box = (r: DOMRect) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })
  for (const r of await socials.evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON() as DOMRect))) {
    expect(r.left).toBeGreaterThanOrEqual(0)
    expect(r.right).toBeLessThanOrEqual(view.width)
    expect(r.bottom).toBeLessThanOrEqual(view.height)
    for (const t of rects) expect(apart(box(r), box(t))).toBeGreaterThanOrEqual(tile - 0.5)
  }
  await tiles.nth(3).click()
  expect(await page.evaluate(() => window.__lastScroll)).toBe('cmu')
  await expect(page.locator('[data-hero-summary]')).toBeVisible()
})

test('the hero leads to GitHub, LinkedIn and Medium, and offers no PDF', async ({ page }) => {
  await openHero(page, '?still=1')
  for (const [name, href] of [
    ['GitHub', contact.github],
    ['LinkedIn', contact.linkedin],
    ['Medium', contact.medium],
  ]) {
    const link = page.locator('#hero').getByRole('link', { name, exact: true })
    await expect(link).toHaveAttribute('href', href)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(link).toBeVisible()
  }
  await expect(page.locator('#hero a[download], #hero .download-button')).toHaveCount(0)
  await expect(page.locator('#hero').getByRole('link', { name: /download|pdf/i })).toHaveCount(0)
  // the footer keeps the PDF
  await expect(page.locator('footer').getByRole('link', { name: /download/i })).toHaveAttribute('href', contact.resumePdf)
})
