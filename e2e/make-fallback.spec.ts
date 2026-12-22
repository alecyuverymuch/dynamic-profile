import { test } from '@playwright/test'
import { openHero } from './helpers'

/**
 * Not a test: writes public/hero-fallback.jpg, the still shown where WebGL is missing.
 * Run it with `npm run shot:fallback` after any change to the high-tier look.
 */
test.skip(!process.env.MAKE_FALLBACK, 'asset generator; run with `npm run shot:fallback`')
test.setTimeout(180_000)

const HIDE = '.vignette, .hero-stage, .hero__summary, .icon-ring { display: none }'

test.describe('landscape', () => {
  test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  test('write public/hero-fallback.jpg', async ({ page }) => {
    await openHero(page, '?tier=high&still=1')
    await page.locator('.glass-scene canvas').screenshot({
      path: 'public/hero-fallback.jpg',
      type: 'jpeg',
      quality: 82,
      // the canvas alone: the page lays the same vignette over the image as over the canvas,
      // and shows the summary line and the icon tiles as HTML beneath the image
      style: HIDE,
    })
  })
})

/**
 * The portrait still, for phones held upright. Its size is FALLBACK_PORTRAIT_SIZE in
 * src/sections/Hero.tsx (390x640 CSS px at 2x): about the space a phone leaves the image
 * above the strip of summary and tiles.
 */
test.describe('portrait', () => {
  test.use({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2 })
  test('write public/hero-fallback-portrait.jpg', async ({ page }) => {
    await openHero(page, '?tier=high&still=1')
    await page.locator('.glass-scene canvas').screenshot({
      path: 'public/hero-fallback-portrait.jpg',
      type: 'jpeg',
      quality: 82,
      style: HIDE,
    })
  })
})
