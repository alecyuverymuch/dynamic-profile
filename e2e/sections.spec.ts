import { expect, test, type Page } from '@playwright/test'
import { institutions } from '../src/content/resume'
import { openHero } from './helpers'

test.setTimeout(180_000)

const prose = (page: Page) => page.locator('#section-accenture .institution__prose p').first()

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

const pointerEvents = (page: Page) => prose(page).evaluate(el => getComputedStyle(el).pointerEvents)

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

test('the keyboard reaches a link in a panel from the top of the page, and the panel shows', async ({ page }) => {
  await openHero(page, '?still=1')
  const link = page.locator('#section-cmu .institution__prose a')
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    if (await link.evaluate(el => el === document.activeElement)) break
  }
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport()
  await expect
    .poll(() => page.locator('#section-cmu').evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 })
    .toBe('1')
})

test('every paragraph is on the page in full: a readable measure, nothing cut off', async ({ page }, info) => {
  await openHero(page, '?still=1')
  const widths = info.project.name === 'desktop' ? [1440, 768, 390, 320] : [page.viewportSize()!.width]
  for (const width of widths) {
    await page.setViewportSize({ width, height: page.viewportSize()!.height })
    const found = await page.locator('.institution__prose p').evaluateAll(els =>
      els.map(el => {
        const r = el.getBoundingClientRect()
        const panel = el.closest('section')!.getBoundingClientRect()
        // 68ch in the paragraph's own type
        const probe = el.appendChild(document.createElement('span'))
        probe.style.cssText = 'position:absolute;visibility:hidden;width:68ch'
        const measure = probe.getBoundingClientRect().width
        probe.remove()
        return {
          text: el.textContent!,
          wide: r.width > measure + 1,
          cut: el.scrollHeight > el.clientHeight + 1 || r.left < panel.left || r.right > panel.right,
        }
      }),
    )
    expect(found.map(f => f.text)).toEqual(
      institutions.flatMap(i => i.paragraphs.map(p => [p.lead, p.text, p.link?.label].filter(Boolean).join(' '))),
    )
    expect(found.filter(f => f.wide), `within the measure at ${width}`).toEqual([])
    expect(found.filter(f => f.cut), `nothing cut at ${width}`).toEqual([])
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
