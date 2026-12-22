import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

// several comparisons each wait for the software-rendered scene to come to rest
test.setTimeout(600_000)

type Clip = { x: number; y: number; width: number; height: number }

const hoveredId = (page: Page) => page.evaluate(() => window.__store.getState().hoveredId)
const border = (page: Page) => page.evaluate(() => window.__hoverBorder)

/** The tile's box, in viewport pixels. */
async function tileBox(page: Page, id: string): Promise<Clip> {
  const box = await page.locator(`[data-icon=${id}]`).boundingBox()
  return box!
}

/** A square around the tile large enough to hold its shard border. */
function around(box: Clip): Clip {
  const pad = Math.round(box.width * 0.6)
  return {
    x: Math.round(box.x) - pad,
    y: Math.round(box.y) - pad,
    width: Math.round(box.width) + 2 * pad,
    height: Math.round(box.height) + 2 * pad,
  }
}

/**
 * The clip once it has stopped changing. The pane keeps easing towards the pointer for
 * a few seconds after each move (longer on the software renderer), so a single shot
 * after a fixed wait can catch it mid-turn.
 */
async function settled(page: Page, clip: Clip): Promise<Buffer> {
  let last = await page.screenshot({ clip })
  let same = 0
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(400)
    const next = await page.screenshot({ clip })
    same = next.equals(last) ? same + 1 : 0
    if (same === 3) return next
    last = next
  }
  throw new Error('the scene never came to rest')
}

test('hover: a shard border forms, shifts with the pointer and dissolves', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'needs a hovering pointer')
  await openHero(page, '?still=1')
  const box = await tileBox(page, 'accenture')
  const clip = around(box)
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  // off the tile, between it and the impact point
  const away = { x: centre.x, y: box.y + box.height + 60 }

  await page.mouse.move(away.x, away.y)
  const unhovered = await settled(page, clip)
  expect(await border(page)).toMatchObject({ visible: 0 })

  await page.mouse.move(centre.x, centre.y)
  await page.waitForTimeout(500)
  expect(await hoveredId(page)).toBe('accenture')
  // The 400 ms limit is on HOVER.formMs and is unit-tested; the software renderer draws
  // a frame or two in that time, so here the border is only given time to finish.
  await expect.poll(async () => (await border(page))!.formed, { timeout: 5000 }).toBe(1)
  expect((await border(page))!.visible).toBe(14)
  const first = await settled(page, clip)
  expect(first.equals(unhovered)).toBe(false)
  const firstOffset = (await border(page))!.offset

  // The same pointer position without the border: what differs is the shards themselves,
  // not the pane's turn or the tile's own hover style.
  await page.evaluate(() => window.__store.getState().setHovered(null))
  await page.waitForTimeout(500)
  await expect.poll(async () => (await border(page))!.visible, { timeout: 5000 }).toBe(0)
  const bare = await settled(page, clip)
  expect(bare.equals(first)).toBe(false)
  await page.evaluate(() => window.__store.getState().setHovered('accenture'))
  await expect.poll(async () => (await border(page))!.formed, { timeout: 5000 }).toBe(1)

  await page.mouse.move(centre.x + 30, centre.y)
  await page.waitForTimeout(500)
  expect(await hoveredId(page)).toBe('accenture')
  const second = await settled(page, clip)
  expect(second.equals(first)).toBe(false)
  const secondOffset = (await border(page))!.offset
  expect(secondOffset[0]).toBeGreaterThan(firstOffset[0])

  await page.mouse.move(away.x, away.y)
  await page.waitForTimeout(500)
  expect(await hoveredId(page)).toBe(null)
  await expect.poll(async () => (await border(page))!.visible, { timeout: 5000 }).toBe(0)
  // byte for byte the unhovered picture, once the pane has turned back
  await expect
    .poll(async () => (await page.screenshot({ clip })).equals(unhovered), { timeout: 30_000, intervals: [500] })
    .toBe(true)
})

test('keyboard focus forms the same border', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one project is enough')
  await openHero(page, '?still=1')
  await page.locator('[data-icon=uw]').focus()
  await page.waitForTimeout(500)
  expect(await hoveredId(page)).toBe('uw')
  await expect.poll(() => border(page), { timeout: 5000 }).toMatchObject({ id: 'uw', formed: 1, visible: 14 })
  await page.locator('[data-icon=uw]').blur()
  await page.waitForTimeout(500)
  await expect.poll(async () => (await border(page))!.visible, { timeout: 5000 }).toBe(0)
})

test('reduced motion: the border appears without animation', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one project is enough')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHero(page, '?still=1')
  await page.evaluate(() => window.__store.getState().setHovered('cmu'))
  // two frames, not a transition
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await border(page)).toMatchObject({ id: 'cmu', formed: 1 })
  await page.evaluate(() => window.__store.getState().setHovered(null))
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await border(page)).toMatchObject({ visible: 0 })
})

test('touch: a tap goes to the section and leaves nothing hovered', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'needs a touch screen')
  const errors: Error[] = []
  page.on('pageerror', e => errors.push(e))
  await openHero(page, '?still=1')
  await page.tap('[data-icon=cmu]')
  // TODO(Task 8): the sections do not exist yet. Replace with: `#section-cmu` top is
  // within 80 px of the viewport top within 2 s.
  expect(await page.evaluate(() => window.__lastScroll)).toBe('cmu')
  expect(await hoveredId(page)).toBe(null)
  await page.waitForTimeout(600)
  expect(await hoveredId(page)).toBe(null)
  expect(await border(page)).toMatchObject({ visible: 0 })
  expect(errors).toEqual([])
})
