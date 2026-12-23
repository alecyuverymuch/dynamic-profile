import { expect, test, type Page } from '@playwright/test'
import { institutions } from '../src/content/resume'
import { FALLBACK_PORTRAIT_SIZE, FALLBACK_SIZE } from '../src/sections/fallbackStill'
import { openHero } from './helpers'

test.setTimeout(180_000)

const SITE = 'http://localhost:5173/'
const tier = (page: Page) => page.evaluate(() => window.__store.getState().tier)

async function expectStillImage(page: Page) {
  const image = page.locator('#hero img[data-hero-fallback]')
  await expect(image).toBeVisible({ timeout: 90_000 })
  // the file is really there and decoded, not a broken-image box: the portrait still on
  // a screen held upright, the landscape one otherwise
  const view = page.viewportSize()!
  const width = view.height > view.width ? FALLBACK_PORTRAIT_SIZE.width : FALLBACK_SIZE.width
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(width)
  expect(await tier(page)).toBe('none')
  await expect(page.locator('#hero canvas')).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveCount(0)
}

test('no WebGL: the still image stands in and the canvas is never mounted', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    let mounted = false
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind === 'webgl2' || kind === 'webgl' || kind === 'experimental-webgl') return null
      return (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
    new MutationObserver(() => {
      if (document.querySelector('canvas')) mounted = true
      ;(window as unknown as { __canvasSeen: boolean }).__canvasSeen = mounted
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto(SITE)
  await expectStillImage(page)
  expect(await page.evaluate(() => (window as unknown as { __canvasSeen?: boolean }).__canvasSeen)).not.toBe(true)
  // one file per project: both write this shot
  await page.screenshot({ path: `e2e/shots/t4-none${test.info().project.name === 'mobile' ? '-mobile' : ''}.png` })
})

test('no WebGL on a phone held upright: the whole name shows, not a crop of it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind === 'webgl2' || kind === 'webgl' || kind === 'experimental-webgl') return null
      return (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto(SITE)
  await expectStillImage(page)
  const shown = await page.locator('#hero img[data-hero-fallback]').evaluate((img: HTMLImageElement) => ({
    src: img.currentSrc,
    fit: getComputedStyle(img).objectFit,
    natural: [img.naturalWidth, img.naturalHeight],
  }))
  expect(shown.src).toMatch(/hero-fallback-portrait\.jpg$/)
  expect(shown.natural).toEqual([FALLBACK_PORTRAIT_SIZE.width, FALLBACK_PORTRAIT_SIZE.height])
  // shown whole: nothing of the still, and so nothing of the name, is cut off
  expect(shown.fit).toBe('contain')
  await page.screenshot({ path: 'e2e/shots/fx1-none-390x844.png' })
})

test('model fails to load: falls back to the still image without an uncaught error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  // whichever model this project's tier asks for
  await page.route('**/models/shards*.glb', r => r.abort())
  await page.goto(SITE)
  await expectStillImage(page)
  await page.waitForTimeout(500)
  expect(errors).toEqual([])
})

test('the WebGL probe succeeds but the real context cannot be made: the resume stays, over the still image', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      // the probe's canvas is never in the document; the scene's is
      if (kind === 'webgl2' && this.isConnected) {
        ;(window as unknown as { __refused: boolean }).__refused = true
        return null
      }
      return (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto(SITE)
  await expectStillImage(page)
  // the scene did ask for its context and was refused: the failure under test happened
  expect(await page.evaluate(() => (window as unknown as { __refused?: boolean }).__refused)).toBe(true)
  for (const institution of institutions) {
    await expect(page.getByRole('heading', { name: institution.name, exact: true })).toBeVisible()
    await expect(page.locator('body')).toContainText(institution.paragraphs[0].text)
  }
  await expect(page.locator('main')).toHaveAttribute('data-reveal', 'static')
  const first = page.locator('.section-panel').first()
  expect(await first.evaluate(el => getComputedStyle(el).opacity)).toBe('1')
  await page.waitForTimeout(500)
  expect(errors).toEqual([])
})

test('WebGL context lost: falls back to the still image', async ({ page }) => {
  await openHero(page, '?still=1')
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    gl.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expectStillImage(page)
})

test('?tier=none: the resume is all there as text, and can be read', async ({ page }) => {
  await page.goto(SITE + '?tier=none')
  await expectStillImage(page)
  const body = page.locator('body')
  for (const institution of institutions) await expect(body).toContainText(institution.paragraphs[0].text)
  // the last paragraph of the longest panel too
  await expect(body).toContainText(institutions[0].paragraphs.at(-1)!.text)
  const first = page.locator('.section-panel').first()
  expect(await first.evaluate(el => [getComputedStyle(el).opacity, getComputedStyle(el).pointerEvents])).toEqual(['1', 'auto'])
})

test('low tier loads the small model only', async ({ page }) => {
  const models: string[] = []
  page.on('request', r => {
    if (r.url().endsWith('.glb')) models.push(new URL(r.url()).pathname)
  })
  await openHero(page, '?tier=low&still=1')
  expect(await tier(page)).toBe('low')
  expect(models).toContain('/models/shards-low.glb')
  expect(models).not.toContain('/models/shards.glb')
  await expect(page.locator('img[data-hero-fallback]')).toHaveCount(0)
})

test('reduced motion: nothing moves on its own, and the glass belongs to the hero', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHero(page)
  expect(await page.evaluate(() => window.__store.getState().reducedMotion)).toBe(true)
  const a = await page.screenshot()
  await page.waitForTimeout(1000)
  const b = await page.screenshot()
  expect(Buffer.compare(a, b)).toBe(0)
  const wrapper = await page.locator('.glass-scene').evaluate(el => {
    const style = getComputedStyle(el)
    return { position: style.position, height: el.getBoundingClientRect().height }
  })
  expect(wrapper.position).toBe('absolute')
  expect(wrapper.height).toBe(page.viewportSize()!.height)
})

test('without the preference the glass stays fixed behind the page', async ({ page }) => {
  await openHero(page, '?still=1')
  expect(await page.evaluate(() => window.__store.getState().reducedMotion)).toBe(false)
  expect(await page.locator('.glass-scene').evaluate(el => getComputedStyle(el).position)).toBe('fixed')
})
