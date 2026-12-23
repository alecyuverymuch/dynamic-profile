import { expect, test, type Page } from '@playwright/test'
import { certifications, contact, institutions, posts, summary } from '../src/content/resume'
import { openHero } from './helpers'

/**
 * The spec's success list, end to end: every tile click lands on its section, all resume
 * text is in the page and selectable with the 3D off, and the GitHub links lead where
 * they should.
 */
test.setTimeout(240_000)

const SECTION_IDS = [...institutions.map(i => `section-${i.id}`), 'section-certifications', 'section-writing']

/** Every string of resume copy the page renders from src/content/resume.ts. */
function resumeText(): string[] {
  const out: string[] = [summary]
  for (const i of institutions) {
    out.push(i.name, i.role, i.location, i.dates, 'Applied', ...i.applied)
    for (const { lead, text, link } of i.paragraphs) {
      out.push(text)
      if (lead) out.push(lead)
      if (link) out.push(link.label)
    }
  }
  for (const c of certifications) out.push(c.name, c.issuer, c.dates)
  for (const p of posts) out.push(p.title, p.date)
  return out
}

/** innerText collapses runs of white space; so does this. */
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * A click on a tile brings its section's heading to the top of the viewport, or, when the
 * page ends before that (the last sections on a very tall screen), scrolls to the very end
 * with the heading in view.
 */
async function expectLandedOn(page: Page, id: string, name: string) {
  const heading = page.locator(`#section-${id} h2`)
  await expect(heading).toHaveText(name)
  const where = () =>
    heading.evaluate(el => {
      const r = el.getBoundingClientRect()
      const atEnd = Math.abs(window.scrollY + innerHeight - document.documentElement.scrollHeight) <= 2
      if (r.top < 0) return 'above the viewport'
      if (r.top < 150) return 'landed'
      if (atEnd && r.bottom <= innerHeight) return 'landed'
      return `at ${Math.round(r.top)}`
    })
  // a smooth scroll under the software renderer takes its time
  await expect.poll(where, { timeout: 20_000, message: `${id} heading` }).toBe('landed')
  await expect.poll(() => page.locator(`#section-${id}`).evaluate(el => getComputedStyle(el).opacity), { timeout: 15_000 }).toBe('1')
}

for (const query of ['?still=1', '?tier=none']) {
  test(`every tile click lands on its section (${query})`, async ({ page }) => {
    if (query === '?tier=none') await page.goto('/' + query)
    else await openHero(page, query)
    for (const { id, name } of institutions) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await expect(page.locator(`[data-icon=${id}]`)).toHaveAttribute('data-dock-state', 'ring')
      await page.locator(`[data-icon=${id}]`).click()
      await expectLandedOn(page, id, name)
    }
  })
}

test('a tall screen: the last tile lands at the end of the page, its heading in view', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'resizes the window; one project is enough')
  await page.setViewportSize({ width: 1440, height: 2400 })
  await openHero(page, '?still=1')
  for (const { id, name } of institutions.slice(3)) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.locator(`[data-icon=${id}]`).click()
    await expectLandedOn(page, id, name)
  }
})

test('with the 3D off, all resume text is in the page, readable and selectable', async ({ page }) => {
  await page.goto('/?tier=none')
  await expect(page.locator('#section-accenture')).toBeVisible()
  const text = squash(await page.evaluate(() => document.body.innerText))
  const missing = resumeText().filter(s => !text.includes(squash(s)))
  expect(missing, 'resume strings missing from the page text').toEqual([])

  for (const id of SECTION_IDS) {
    const section = page.locator(`#${id}`)
    await section.scrollIntoViewIfNeeded()
    expect(await section.evaluate(el => getComputedStyle(el).userSelect)).not.toBe('none')
    // a double click on the heading selects a word of it, as a reader would
    const heading = section.locator('h2')
    // on the start of the heading's text, not the empty end of its line
    await heading.dblclick({ position: { x: 12, y: 12 } })
    const word = squash(await page.evaluate(() => window.getSelection()?.toString() ?? ''))
    expect(word.length, `a word selected in ${id}`).toBeGreaterThan(0)
    expect(squash((await heading.textContent()) ?? '')).toContain(word)
    // and a range across the whole section reads as its text
    const range = await section.evaluate(el => {
      const selection = window.getSelection()!
      selection.removeAllRanges()
      const r = document.createRange()
      r.selectNodeContents(el)
      selection.addRange(r)
      return selection.toString()
    })
    expect(squash(range).length, `the text of ${id} selected`).toBeGreaterThan(20)
  }
})

for (const query of ['?still=1', '?tier=none']) {
  test(`the GitHub links are in the hero, the footer and the CMU panel; the PDF only in the footer (${query})`, async ({ page }) => {
    if (query === '?tier=none') await page.goto('/' + query)
    else await openHero(page, query)
    const hero = page.locator('#hero')
    for (const [name, href] of [
      ['GitHub', contact.github],
      ['LinkedIn', contact.linkedin],
      ['Medium', contact.medium],
    ]) {
      await expect(hero.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
      await expect(hero.getByRole('link', { name, exact: true })).toBeInViewport()
    }
    await expect(hero.locator('a[download]')).toHaveCount(0)
    await expect(page.locator('a[download]')).toHaveCount(1)
    await expect(page.locator('footer a[download]')).toHaveAttribute('href', contact.resumePdf)
    await expect(page.locator('footer').getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', contact.github)
    const project = institutions.find(i => i.id === 'cmu')!.paragraphs.find(p => p.link)!.link!
    await expect(page.locator('#section-cmu').getByRole('link', { name: project.label })).toHaveAttribute('href', project.href)
  })
}

test('docking: no two tiles cross on screen on their way to the panels', async ({ page }) => {
  await openHero(page, '?still=1')
  const crossings: string[] = []
  for (let e = 0.2; e <= 0.7; e += 0.01) {
    await page.evaluate(f => {
      window.scrollTo({ top: Math.round(f * document.getElementById('hero')!.offsetHeight), behavior: 'instant' })
    }, e)
    await expect.poll(() => page.evaluate(() => window.__store.getState().explode), { timeout: 10_000 }).toBeCloseTo(e, 2)
    const found = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll<HTMLElement>('[data-icon]')].map(el => ({ id: el.dataset.icon, r: el.getBoundingClientRect() }))
      const seen = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
      const out: string[] = []
      for (let i = 0; i < tiles.length; i++)
        for (let j = i + 1; j < tiles.length; j++) {
          const a = tiles[i].r
          const b = tiles[j].r
          const across = Math.min(a.right, b.right) - Math.max(a.left, b.left)
          const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          if (across > 0 && down > 0 && seen(a) && seen(b)) out.push(`${tiles[i].id}x${tiles[j].id}`)
        }
      return out
    })
    for (const f of found) crossings.push(`${f} at ${e.toFixed(2)}`)
  }
  expect(crossings).toEqual([])
})
