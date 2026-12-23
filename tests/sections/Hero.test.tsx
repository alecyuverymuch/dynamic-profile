// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contact, institutions } from '../../src/content/resume'
import { heroPixels } from '../../src/scene/layout'
import { Hero } from '../../src/sections/Hero'
import { useStore } from '../../src/state/store'

const LINKS = [
  ['GitHub', contact.github],
  ['LinkedIn', contact.linkedin],
  ['Medium', contact.medium],
] as const

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useStore.setState({ tier: 'high', reducedMotion: false, explode: 0, hoveredId: null })
})

/** The checks that hold on every tier: three named profile links after the five tiles, and no PDF. */
function expectSocialTiles() {
  const hero = screen.getByRole('banner')
  for (const [name, href] of LINKS) {
    const link = within(hero).getByRole('link', { name })
    expect(link).toHaveAttribute('href', href)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveClass('social-link')
    const glyph = link.querySelector('svg')!
    expect(glyph).toHaveAttribute('aria-hidden', 'true')
    expect(glyph.querySelector('path')!.getAttribute('d')!.length).toBeGreaterThan(50)
  }
  // the hero offers no PDF: the footer does
  expect(within(hero).queryByRole('link', { name: /download|pdf/i })).toBeNull()
  expect(hero.querySelector('[download]')).toBeNull()
  // in the page, so in Tab order, the profiles come after the five institution tiles
  const stops = [...hero.querySelectorAll('button, a')].map(el => (el as HTMLElement).dataset.icon ?? el.getAttribute('aria-label'))
  expect(stops).toEqual([...institutions.map(i => i.id), 'GitHub', 'LinkedIn', 'Medium'])
}

describe('no canvas', () => {
  beforeEach(() => {
    useStore.setState({ tier: 'none' })
    render(<Hero />)
  })

  it('the social links are a row under the summary, in the strip, after the tiles in the page', () => {
    expectSocialTiles()
    const row = screen.getByRole('list', { name: 'Profiles' })
    expect(row).toHaveClass('social-links')
    expect(row.closest('.hero__intro')!.querySelector('[data-hero-summary]')).not.toBeNull()
    expect(row.closest('[data-hero-tiles]')).not.toBeNull()
  })
})

describe('on the glass', () => {
  const viewport = { width: 1440, height: 900 }
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      ...viewport,
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: viewport.width,
      bottom: viewport.height,
      toJSON: () => ({}),
    })
    useStore.setState({ tier: 'high' })
    render(<Hero />)
  })

  it('the social links lie on the arc, in the stage that leaves on scroll', () => {
    expectSocialTiles()
    const stage = document.querySelector<HTMLElement>('.hero-stage')!
    const at = heroPixels(viewport)
    LINKS.forEach(([name], i) => {
      const slot = screen.getByRole('link', { name }).closest('li')!
      expect(stage).toContainElement(slot)
      const [left, top] = slot.style.transform.match(/-?[\d.]+/g)!.map(Number)
      expect(left).toBeCloseTo(at.socials[i].x - at.socialSize / 2, 1)
      expect(top).toBeCloseTo(at.socials[i].y - at.socialSize / 2, 1)
    })
    expect(at.socialSize / at.tileSize).toBeCloseTo(0.8)
    // the summary is there too, and nothing else of the hero leaves with the stage
    expect(stage.querySelector('[data-hero-summary]')).not.toBeNull()
    expect(stage.querySelectorAll('a')).toHaveLength(3)
  })
})
