import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/**
 * The Descent background behind the sections: contour lines and one point walking
 * downhill. Nothing is drawn while the glass is still in the hero; once it has cleared
 * the layer fades in, and the canvas keeps redrawing at about 30 fps, but not while the
 * tab is hidden. Also writes the descent-* screenshots for the checklist.
 */
test.setTimeout(180_000)

/**
 * `PERF=1` runs on the Mac's GPU (ANGLE Metal, run headed) instead of the software
 * renderer, which cannot draw this page at 30 fps: see the idle redraw test.
 */
if (process.env.PERF) test.use({ launchOptions: { args: ['--use-angle=metal', '--ignore-gpu-blocklist'] } })

type Descent = { opacity: number; point: [number, number]; frames: number; restarts: number }

declare global {
  interface Window {
    __descent?: Descent
    __explodeShown?: number
    __frameloop?: 'always' | 'demand'
    __idleRedraw?: { ticks: number }
  }
}

const descent = (page: Page) => page.evaluate(() => window.__descent)
const frames = (page: Page) => page.evaluate(() => window.__descent?.frames ?? 0)

const heroRange = (page: Page) => page.evaluate(() => document.getElementById('hero')!.getBoundingClientRect().height)

async function scrollToY(page: Page, y: number) {
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y)
}

/** Scrolls until the drawn explosion is about `fraction`, then waits for it to settle there. */
async function scrollHero(page: Page, fraction: number) {
  await scrollToY(page, Math.round(fraction * (await heroRange(page))))
  await page.waitForFunction(
    f => Math.abs(window.__store.getState().explode - f) < 0.05 && window.__explodeShown === window.__store.getState().explode,
    fraction,
    // mid-explosion the software renderer draws a frame every second or so, and the drawn
    // explosion closes its gap a share per frame
    { timeout: 60_000 },
  )
}

/** The bottom of the page, with the explosion complete and the canvas idling on demand. */
async function toBottom(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForFunction(() => window.__frameloop === 'demand', undefined, { timeout: 30_000 })
}

/** The renderer drawing the page's canvas is a real GPU, not a software one. */
const realGpu = (page: Page) =>
  page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    return name !== '' && !/swiftshader|llvmpipe|software/i.test(name)
  })

/** Pretends the tab is hidden (or shown again), as the page sees it. */
async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test('nothing is drawn before the glass clears', async ({ page }) => {
  await openHero(page)
  await scrollHero(page, 0.6)
  await page.waitForTimeout(500)
  expect((await descent(page))?.opacity).toBe(0)
  const before = await frames(page)
  await page.waitForTimeout(500)
  expect(await frames(page)).toBe(before)
})

test('the fade follows the explosion', async ({ page }) => {
  await openHero(page)
  await toBottom(page)
  await expect.poll(async () => (await descent(page))?.opacity, { timeout: 10_000 }).toBe(1)
  await scrollToY(page, 0)
  await expect.poll(async () => (await descent(page))?.opacity, { timeout: 10_000 }).toBe(0)
})

test('the idle redraw runs at about 30 fps', async ({ page }) => {
  await openHero(page)
  await toBottom(page)
  await page.waitForTimeout(500)
  const count = () => page.evaluate(() => ({ drawn: window.__descent!.frames, ticks: window.__idleRedraw?.ticks ?? 0 }))
  const before = await count()
  await page.waitForTimeout(2000)
  const after = await count()
  const drawn = after.drawn - before.drawn
  const ticks = after.ticks - before.ticks
  // never faster than about 30 a second
  expect(ticks).toBeGreaterThan(0)
  expect(ticks).toBeLessThanOrEqual(75)
  expect(drawn).toBeGreaterThan(0)
  expect(drawn).toBeLessThanOrEqual(75)
  // and at that rate where the scene can be drawn at it. The software renderer draws this
  // page at a few frames a second, and each frame holds the main thread long enough
  // that even the timer cannot keep time: run with PERF=1 --headed for the full check.
  if (!(await realGpu(page))) return
  expect(ticks).toBeGreaterThanOrEqual(40)
  expect(drawn).toBeGreaterThanOrEqual(40)
})

test('it stops when the tab is hidden', async ({ page }) => {
  await openHero(page)
  await toBottom(page)
  await page.waitForTimeout(300)
  await setHidden(page, true)
  // no more frames are asked for from here on
  const ticks = await page.evaluate(() => window.__idleRedraw?.ticks ?? 0)
  // a frame already asked for may still land: under the software renderer it can take
  // two seconds to, so wait until none has for that long
  let before = await frames(page)
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(2500)
    const now = await frames(page)
    if (now === before) break
    before = now
  }
  await page.waitForTimeout(1000)
  expect(await frames(page)).toBe(before)
  expect(await page.evaluate(() => window.__idleRedraw?.ticks ?? 0)).toBe(ticks)
  await setHidden(page, false)
  await expect.poll(() => frames(page), { timeout: 10_000 }).toBeGreaterThan(before + 1)
})

test('the point descends', async ({ page }) => {
  await openHero(page, '?descentSeed=7')
  await toBottom(page)
  await expect.poll(async () => (await descent(page))?.opacity, { timeout: 10_000 }).toBe(1)
  const start = (await descent(page))!
  await page.waitForTimeout(3000)
  const later = (await descent(page))!
  expect(later.restarts).toBe(start.restarts)
  expect(Math.hypot(later.point[0] - start.point[0], later.point[1] - start.point[1])).toBeGreaterThan(0.002)
  for (const v of later.point) {
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThanOrEqual(1)
  }
})

test('idle, nothing but the Descent moves: the pointer leaves the scene alone', async ({ page }) => {
  // the layer off, so the canvas should not change at all between idle frames
  await openHero(page, '?descent=0')
  await page.mouse.move(60, 60)
  await toBottom(page)
  // only the canvas left to see (the footer's globe animates on its own)
  await page.addStyleTag({
    content: 'body * { visibility: hidden !important } .glass-scene, .glass-scene * { visibility: visible !important }',
  })
  await page.waitForTimeout(1500)
  const canvas = page.locator('.glass-scene canvas')
  const before = await canvas.screenshot()
  const ticks = await page.evaluate(() => window.__idleRedraw?.ticks ?? 0)
  const box = page.viewportSize()!
  await page.mouse.move(box.width - 60, box.height - 60, { steps: 8 })
  await page.waitForTimeout(3000)
  // idle frames were asked for in between, so the scene had its chance to move
  expect(await page.evaluate(() => window.__idleRedraw?.ticks ?? 0)).toBeGreaterThan(ticks)
  expect((await canvas.screenshot()).equals(before)).toBe(true)
})

test('a resize picks a new terrain for the new shape', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'a window resize is a desktop case')
  await openHero(page, '?descentSeed=7')
  await toBottom(page)
  await expect.poll(async () => (await descent(page))?.opacity, { timeout: 10_000 }).toBe(1)
  const before = (await descent(page))!.restarts
  await page.setViewportSize({ width: 1100, height: 900 })
  await expect.poll(async () => (await descent(page))!.restarts, { timeout: 15_000 }).toBe(before + 1)
  // a phone toolbar's worth of height is not a new shape
  await page.setViewportSize({ width: 1100, height: 860 })
  await page.waitForTimeout(1500)
  expect((await descent(page))!.restarts).toBe(before + 1)
})

test('reduced motion keeps the sections plain', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHero(page)
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(1000)
  const d = await descent(page)
  expect(d === undefined || d.opacity === 0).toBe(true)
  await expect(page.locator('.glass-scene--in-hero')).toHaveCount(1)
})

test('no 3D keeps the sections plain', async ({ page }) => {
  await page.goto('/?tier=none')
  await page.waitForLoadState('load')
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(1500)
  await expect(page.locator('.glass-scene canvas')).toHaveCount(0)
  expect(await descent(page)).toBeUndefined()
})

test('screenshots at the bottom', async ({ page }, info) => {
  const project = info.project.name
  await openHero(page, '?descentSeed=7')
  await toBottom(page)
  await expect.poll(async () => (await descent(page))?.opacity, { timeout: 10_000 }).toBe(1)
  // a second or so of descent, so there is a trail
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `e2e/shots/descent-bottom-${project}.png` })
  if (project !== 'desktop') return
  await page.addStyleTag({ content: '.sections { visibility: hidden }' })
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'e2e/shots/descent-bare-desktop.png' })
})
