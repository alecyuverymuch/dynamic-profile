import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { institutions } from '../src/content/resume'
import { openHero } from './helpers'

/**
 * axe on the page as a visitor meets it: the high tier on the desktop, the still image
 * (`none`), and the phone's own tier on the mobile project. Each at the top of the page and
 * at its end, where every panel is shown. No `serious` or `critical` violation is allowed.
 */
test.setTimeout(240_000)

async function audit(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const bad = violations
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${where}: ${v.id} (${v.impact}) ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)
  expect(bad).toEqual([])
}

async function auditTopAndEnd(page: Page, label: string) {
  await audit(page, `${label}, top`)
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect
    .poll(() => page.locator('#section-writing').evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 })
    .toBe('1')
  await audit(page, `${label}, end`)
}

test('the live glass page has no serious or critical violations', async ({ page }, info) => {
  // the desktop gets the high tier; the phone gets the tier it is given
  await openHero(page, info.project.name === 'desktop' ? '?tier=high&still=1' : '?still=1')
  await auditTopAndEnd(page, info.project.name)
})

test('the no-WebGL page has no serious or critical violations', async ({ page }, info) => {
  await page.goto('/?tier=none')
  await expect(page.locator('#hero img[data-hero-fallback]')).toBeVisible()
  await auditTopAndEnd(page, `${info.project.name}, none`)
})

test('reduced motion has no serious or critical violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHero(page, '?still=1')
  await auditTopAndEnd(page, 'reduced motion')
})

test('one h1, and a heading for every section', async ({ page }) => {
  await page.goto('/?tier=none')
  await expect(page.locator('h1')).toHaveCount(1)
  await expect(page.locator('h1')).toHaveText('Alec Yu')
  for (const { id, name } of institutions) await expect(page.locator(`#section-${id} h2`)).toHaveText(name)
  for (const id of ['skills', 'certifications', 'writing']) await expect(page.locator(`#section-${id} h2`)).toHaveCount(1)
})

test('Tab order: the ring tiles in ring order, then the section content', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard order; one project is enough')
  await openHero(page, '?still=1')
  const order: string[] = []
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    order.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el) return ''
        if (el.dataset.icon) return `tile:${el.dataset.icon}`
        if (el.closest('.hero')) return `hero:${el.getAttribute('aria-label') ?? el.textContent?.trim()}`
        const section = el.closest('section')
        return section ? `section:${section.id}` : `other:${el.tagName}`
      }),
    )
  }
  // the summary's links first: the PDF, then the three profiles
  expect(order.slice(0, 4)).toEqual(['hero:Download resume (PDF)', 'hero:GitHub', 'hero:LinkedIn', 'hero:Medium'])
  const tiles = order.filter(o => o.startsWith('tile:'))
  expect(tiles).toEqual(institutions.map(i => `tile:${i.id}`))
  // nothing of the sections comes before the last tile, and the first stop after it is in a section
  const lastTile = order.lastIndexOf(`tile:${institutions[4].id}`)
  expect(order.slice(0, lastTile).some(o => o.startsWith('section:'))).toBe(false)
  expect(order[lastTile + 1]).toMatch(/^section:section-cmu$/)
})

test('focus rings show on the dark ground', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard focus; one project is enough')
  await page.goto('/?tier=none')
  const ring = async (selector: string) => {
    await page.locator(selector).first().focus()
    return page.locator(selector).first().evaluate(el => {
      const s = getComputedStyle(el)
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor }
    })
  }
  // focus() from script counts as keyboard focus for :focus-visible on these elements
  await page.keyboard.press('Tab')
  for (const selector of ['[data-icon]', '.download-button', '.social-links a', '.sections a', '.site-footer li a']) {
    const r = await ring(selector)
    expect(r.style, selector).not.toBe('none')
    expect(r.width, selector).toBeGreaterThanOrEqual(2)
    // a light ring: every channel well above the near-black ground
    const [red, green, blue] = r.color.match(/\d+(\.\d+)?/g)!.map(Number)
    expect(Math.min(red, green, blue), selector).toBeGreaterThan(180)
  }
})
