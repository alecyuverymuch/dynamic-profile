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
  for (const id of ['certifications', 'writing']) await expect(page.locator(`#section-${id} h2`)).toHaveCount(1)
  await expect(page.locator('#section-skills')).toHaveCount(0)
})

test('Tab order: the ring tiles in ring order, then the social tiles, then the section content', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard order; one project is enough')
  await openHero(page, '?still=1')
  const order: string[] = []
  const rings: Record<string, string> = {}
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    const [stop, outline] = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el) return ['', '']
      const s = getComputedStyle(el)
      const outline = `${s.outlineStyle} ${parseFloat(s.outlineWidth)}`
      if (el.dataset.icon) return [`tile:${el.dataset.icon}`, outline]
      if (el.closest('.hero')) return [`hero:${el.getAttribute('aria-label') ?? el.textContent?.trim()}`, outline]
      const section = el.closest('section')
      return [section ? `section:${section.id}` : `other:${el.tagName}`, outline]
    })
    order.push(stop)
    rings[stop] = outline
  }
  // the hero's stops: the five tiles, then the three profiles on the outer arc, and no PDF
  const ids = institutions.map(i => `tile:${i.id}`)
  expect(order.slice(0, 8)).toEqual([...ids, 'hero:GitHub', 'hero:LinkedIn', 'hero:Medium'])
  expect(order.some(o => /download|pdf/i.test(o))).toBe(false)
  // the first stop after them is in a section
  expect(order[8]).toMatch(/^section:section-cmu$/)
  // a visible focus ring on the glass
  for (const name of ['GitHub', 'LinkedIn', 'Medium']) expect(rings[`hero:${name}`]).toBe('solid 2')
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
  for (const selector of ['[data-icon]', '.social-link', '.download-button', '.sections a', '.site-footer li a']) {
    const r = await ring(selector)
    expect(r.style, selector).not.toBe('none')
    expect(r.width, selector).toBeGreaterThanOrEqual(2)
    // a light ring: every channel well above the near-black ground
    const [red, green, blue] = r.color.match(/\d+(\.\d+)?/g)!.map(Number)
    expect(Math.min(red, green, blue), selector).toBeGreaterThan(180)
  }
})
