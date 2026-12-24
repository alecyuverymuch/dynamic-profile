import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/**
 * The glass tiles crack on hover and focus, hold while the pointer stays, and mend on
 * leave. Waits on `window.__tileCrack`, never on timeouts. Also writes the ft3-*
 * screenshots for the checklist (desktop).
 */
test.setTimeout(240_000)

type Crack = { id: string | null; state: 'whole' | 'cracking' | 'held' | 'mending'; pieces: number; resting: boolean; clock: number; front: number }

declare global {
  interface Window {
    __tileCrack?: Crack
    __glassTiles?: { ready: boolean }
    /** Every crack state seen, in order, one entry per change. */
    __crackStates?: string[]
  }
}

/** Records each change of `__tileCrack.state` (with its id), every animation frame. */
async function recordStates(page: Page) {
  await page.evaluate(() => {
    window.__crackStates = []
    const look = () => {
      const c = window.__tileCrack
      const entry = c ? `${c.id}:${c.state}` : 'none'
      const seen = window.__crackStates!
      if (seen[seen.length - 1] !== entry) seen.push(entry)
      requestAnimationFrame(look)
    }
    look()
  })
}

async function openTiles(page: Page, query = '?still=1') {
  await openHero(page, query)
  await page.waitForFunction(() => window.__glassTiles?.ready === true, undefined, { timeout: 60_000 })
  await recordStates(page)
}

const crack = (page: Page) => page.evaluate(() => window.__tileCrack!)
const until = (page: Page, fn: (c: Crack) => boolean) =>
  page.waitForFunction(f => !!window.__tileCrack && new Function('c', `return (${f})(c)`)(window.__tileCrack), fn.toString(), {
    timeout: 60_000,
  })

/** Moves the pointer onto a tile from its left, ending `at` across it (0..1). */
async function enter(page: Page, selector: string, at = { x: 0.4, y: 0.45 }) {
  const box = (await page.locator(selector).boundingBox())!
  await page.mouse.move(box.x - 20, box.y + box.height * at.y)
  await page.mouse.move(box.x + box.width * at.x, box.y + box.height * at.y, { steps: 3 })
  return box
}

async function leave(page: Page) {
  await page.mouse.move(40, 40, { steps: 2 })
}

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile)

  test('hover cracks the tile, leave mends it', async ({ page }) => {
    await openTiles(page)
    await enter(page, '[data-icon=cmu]')
    await until(page, c => c.id === 'cmu' && c.state === 'held' && c.resting)
    expect((await crack(page)).pieces).toBeGreaterThan(4)
    await leave(page)
    await until(page, c => c.id === 'cmu' && c.state === 'whole')
    const seen = await page.evaluate(() => window.__crackStates!)
    expect(seen.filter(s => s.startsWith('cmu:'))).toEqual(['cmu:cracking', 'cmu:held', 'cmu:mending', 'cmu:whole'])
    expect((await crack(page)).pieces).toBe(0)
  })

  test('a social tile cracks the same way', async ({ page }) => {
    await openTiles(page)
    await enter(page, '[data-social=github]')
    await until(page, c => c.id === 'github' && c.state === 'held')
    expect((await crack(page)).pieces).toBeGreaterThan(4)
    await leave(page)
    await until(page, c => c.id === 'github' && c.state === 'whole')
  })

  test('every hover breaks differently', async ({ page }) => {
    await openTiles(page)
    const counts: number[] = []
    for (let i = 0; i < 3; i++) {
      await enter(page, '[data-icon=jci]', { x: 0.2 + i * 0.25, y: 0.3 + i * 0.2 })
      await until(page, c => c.id === 'jci' && c.state === 'held')
      counts.push((await crack(page)).pieces)
      await leave(page)
      await until(page, c => c.state === 'whole')
    }
    expect(counts.every(n => n > 4)).toBe(true)
  })

  test('keyboard focus cracks the tile, blur mends it', async ({ page }) => {
    await openTiles(page)
    await page.keyboard.press('Tab')
    const id = await page.evaluate(() => (document.activeElement as HTMLElement).dataset.icon)
    await until(page, c => c.state === 'held')
    expect((await crack(page)).id).toBe(id)
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await until(page, c => c.state === 'whole')
  })

  test('scrolled a little, with the tiles still on the ring, hover still cracks', async ({ page }) => {
    await openTiles(page)
    await page.mouse.move(5, 5)
    await page.mouse.wheel(0, 120)
    await expect.poll(() => page.evaluate(() => window.__store!.getState().explode)).toBeGreaterThan(0)
    await expect(page.locator('[data-icon=cmu]')).toHaveAttribute('data-dock-state', 'ring')
    await enter(page, '[data-icon=cmu]')
    await until(page, c => c.id === 'cmu' && c.state === 'held')
    expect((await crack(page)).pieces).toBeGreaterThan(4)
    await enter(page, '[data-social=github]')
    await until(page, c => c.id === 'github' && c.state === 'held')
  })

  test('a held crack goes at once when its tile starts flying to its panel', async ({ page }) => {
    await openTiles(page)
    await enter(page, '[data-icon=accenture]')
    await until(page, c => c.id === 'accenture' && c.state === 'held')
    const tile = page.locator('[data-icon=accenture]')
    for (let i = 0; i < 40 && (await tile.getAttribute('data-dock-state')) === 'ring'; i++) await page.mouse.wheel(0, 60)
    await expect(tile).not.toHaveAttribute('data-dock-state', 'ring')
    // gone at once: well inside the second a mend takes (CRACK_TIMING), not mended over it
    await expect.poll(() => page.evaluate(() => window.__tileCrack?.state), { timeout: 400, intervals: [20] }).toBe('whole')
    expect((await crack(page)).pieces).toBe(0)
  })
})

test.describe('reduced motion', () => {
  test.skip(({ isMobile }) => isMobile)

  test('the crack appears and goes at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openTiles(page, '')
    expect(await page.evaluate(() => window.__store.getState().reducedMotion)).toBe(true)
    await enter(page, '[data-icon=cmu]')
    await until(page, c => c.id === 'cmu' && c.state === 'held' && c.resting)
    await leave(page)
    await until(page, c => c.state === 'whole')
    const seen = await page.evaluate(() => window.__crackStates!)
    expect(seen.filter(s => s.startsWith('cmu:'))).toEqual(['cmu:held', 'cmu:whole'])
  })
})

test('a tap does not leave a tile cracked', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch')
  await openTiles(page)
  await page.locator('[data-icon=cmu]').tap()
  await page.waitForFunction(() => window.__store.getState().hoveredId === null)
  await until(page, c => c.state === 'whole')
})

test('screenshots', async ({ page, isMobile }) => {
  test.skip(isMobile)
  await openTiles(page)
  const shot = (name: string, clip?: { x: number; y: number; width: number; height: number }) =>
    page.screenshot({ path: `e2e/shots/${name}.png`, clip })
  const around = (b: { x: number; y: number; width: number; height: number }) => ({
    x: b.x - b.width * 0.6,
    y: b.y - b.height * 0.6,
    width: b.width * 2.2,
    height: b.height * 2.2,
  })

  const cmu = await enter(page, '[data-icon=cmu]', { x: 0.35, y: 0.4 })
  await until(page, c => c.id === 'cmu' && c.clock >= 0.12)
  await shot('ft3-crack-early')
  await until(page, c => c.id === 'cmu' && c.state === 'held' && c.resting)
  await shot('ft3-held')
  await shot('ft3-held-crop', around(cmu))
  await leave(page)
  await until(page, c => c.state === 'mending' && c.front >= 0.45)
  await shot('ft3-mending')
  await until(page, c => c.state === 'whole')
  await shot('ft3-mended')

  const linkedin = await enter(page, '[data-social=linkedin]', { x: 0.6, y: 0.35 })
  await until(page, c => c.id === 'linkedin' && c.state === 'held' && c.resting)
  await shot('ft3-social-held-crop', around(linkedin))
  await leave(page)

  await openTiles(page, '?still=1&tier=low')
  await enter(page, '[data-icon=cmu]', { x: 0.35, y: 0.4 })
  await until(page, c => c.id === 'cmu' && c.state === 'held' && c.resting)
  await shot('ft3-held-low')
})
