import { expect, test, type Page } from '@playwright/test'
import { openHero } from './helpers'

/**
 * The frosted 3D tiles at rest: each lines up with its HTML button or link (the click and
 * focus target) to within a pixel, and once they have drawn, the HTML tiles on the ring
 * and the arc hide their own glass but keep their box. Also writes the rest screenshots
 * (ft2-*) for the checklist.
 */
test.setTimeout(240_000)

type Box = { left: number; top: number; right: number; bottom: number }
type Tile = { id: string; kind: 'institution' | 'social'; visible: boolean; fade: number; box: Box }

declare global {
  interface Window {
    __glassTiles?: { ready: boolean; tiles: Tile[] }
  }
}

async function openTiles(page: Page, query = '?still=1') {
  await openHero(page, query)
  await page.waitForFunction(() => window.__glassTiles?.ready === true, undefined, { timeout: 60_000 })
}

/** Each 3D tile's projected front and its HTML element's box, both in viewport pixels. */
function measure(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('.glass-scene canvas')!.getBoundingClientRect()
    return window.__glassTiles!.tiles.map(tile => {
      const selector =
        tile.kind === 'institution' ? `button.icon-tile[data-icon="${tile.id}"]` : `a.social-link[data-social="${tile.id}"]`
      const r = document.querySelector(selector)!.getBoundingClientRect()
      const b = tile.box
      return {
        id: tile.id,
        kind: tile.kind,
        visible: tile.visible,
        three: [b.left + canvas.left, b.top + canvas.top, b.right + canvas.left, b.bottom + canvas.top],
        html: [r.left, r.top, r.right, r.bottom],
      }
    })
  })
}

for (const tier of ['high', 'low'] as const) {
  test(`each 3D tile covers its HTML tile to within a pixel, ${tier} tier`, async ({ page }) => {
    await openTiles(page, `?still=1&tier=${tier}`)
    const got = await measure(page)
    expect(got).toHaveLength(8)
    for (const tile of got) {
      expect(tile.visible, tile.id).toBe(true)
      const error = Math.max(...tile.three.map((v, k) => Math.abs(v - tile.html[k])))
      expect(error, `${tile.id}: 3D ${tile.three.join(', ')} vs HTML ${tile.html.join(', ')}`).toBeLessThanOrEqual(1)
    }
  })
}

test('once the 3D tiles have drawn, the HTML tiles keep their box and focus but not their glass', async ({ page }, info) => {
  await openTiles(page)
  await expect(page.locator('header.hero--glass-tiles')).toHaveCount(1)
  const looks = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button.icon-tile, a.social-link')].map(el => {
      const style = getComputedStyle(el)
      const logo = el.querySelector('.icon-tile__logo, svg')!
      return {
        background: style.backgroundImage + ' ' + style.backgroundColor,
        border: style.borderTopColor,
        shadow: style.boxShadow,
        logo: getComputedStyle(logo).visibility,
        width: el.getBoundingClientRect().width,
      }
    }),
  )
  expect(looks).toHaveLength(8)
  for (const look of looks) {
    expect(look.background).toBe('none rgba(0, 0, 0, 0)')
    expect(look.border).toBe('rgba(0, 0, 0, 0)')
    expect(look.shadow).toBe('none')
    expect(look.logo).toBe('hidden')
    expect(look.width).toBeGreaterThan(30)
  }
  // still the keyboard's: focus lands on the tile and draws its outline
  if (info.project.name === 'desktop') {
    await page.keyboard.press('Tab')
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      return { icon: el.dataset.icon, outline: getComputedStyle(el).outlineStyle }
    })
    expect(outline.icon).toBeTruthy()
    expect(outline.outline).toBe('solid')
  }
})

test('a tile leaving the ring is the HTML tile again; scrolling back hands it back', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openTiles(page)
  // well into the explosion: every institution tile has left the ring, the socials have faded
  await page.evaluate(async () => {
    for (let y = 0; window.__store.getState().explode < 0.95 && y < document.documentElement.scrollHeight; y += innerHeight / 4) {
      window.scrollTo(0, y)
      await new Promise(r => setTimeout(r, 50))
    }
  })
  await page.waitForFunction(() => window.__glassTiles!.tiles.every(t => !t.visible), undefined, { timeout: 60_000 })
  const flying = page.locator('button.icon-tile[data-dock-state="flight"], button.icon-tile[data-dock-state="docked"]')
  await expect(flying).toHaveCount(5)
  const background = await flying.first().evaluate(el => getComputedStyle(el).backgroundColor)
  expect(background).not.toBe('rgba(0, 0, 0, 0)')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForFunction(() => window.__glassTiles!.tiles.every(t => t.visible && t.fade === 1), undefined, { timeout: 60_000 })
})

test('a tile in flight hands off to the HTML tile, and back at the top', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await openTiles(page)
  const first = page.locator('button.icon-tile').first()
  const id = await first.getAttribute('data-icon')
  const look = () => first.evaluate(el => getComputedStyle(el).backgroundColor)
  const three = () => page.evaluate(i => window.__glassTiles!.tiles.find(t => t.id === i)!.visible, id)

  // small steps, so the scroll stops while the tile is still on its way
  await page.evaluate(async () => {
    const tile = document.querySelector<HTMLElement>('button.icon-tile')!
    for (let y = 0; tile.dataset.dockState !== 'flight' && y < document.documentElement.scrollHeight; y += innerHeight / 20) {
      window.scrollTo({ top: y, behavior: 'instant' })
      await new Promise(r => setTimeout(r, 50))
    }
  })
  await expect(first).toHaveAttribute('data-dock-state', 'flight')
  await expect.poll(three, { timeout: 60_000 }).toBe(false)
  expect(await look()).not.toBe('rgba(0, 0, 0, 0)')

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(first).toHaveAttribute('data-dock-state', 'ring')
  await expect.poll(three, { timeout: 60_000 }).toBe(true)
  await expect.poll(look).toBe('rgba(0, 0, 0, 0)')
})

test('rest screenshots', async ({ page }, info) => {
  if (info.project.name === 'mobile') {
    await openTiles(page)
    await page.screenshot({ path: 'e2e/shots/ft2-rest-mobile.png' })
    return
  }
  await openTiles(page, '?still=1&tier=low')
  await page.screenshot({ path: 'e2e/shots/ft2-rest-low.png' })
  await openTiles(page)
  await page.screenshot({ path: 'e2e/shots/ft2-rest-high.png' })
  // one institution tile and the social tile nearest it, with a margin
  const got = await measure(page)
  const pick = [got.find(t => t.id === 'cmu')!, got.find(t => t.id === 'github')!]
  const left = Math.min(...pick.map(t => t.html[0])) - 24
  const top = Math.min(...pick.map(t => t.html[1])) - 24
  const right = Math.max(...pick.map(t => t.html[2])) + 24
  const bottom = Math.max(...pick.map(t => t.html[3])) + 24
  await page.screenshot({ path: 'e2e/shots/ft2-rest-crop.png', clip: { x: left, y: top, width: right - left, height: bottom - top } })
})
