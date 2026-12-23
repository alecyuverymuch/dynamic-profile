// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { contact } from '../../src/content/resume'
import { Hero } from '../../src/sections/Hero'
import { useStore } from '../../src/state/store'

// with no canvas the hero needs no measured stage: the links are in the static strip
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  useStore.setState({ tier: 'none' })
  render(<Hero />)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const LINKS = [
  ['GitHub', contact.github],
  ['LinkedIn', contact.linkedin],
  ['Medium', contact.medium],
] as const

it('the hero has three named social links, in a new tab', () => {
  for (const [name, href] of LINKS) {
    const link = screen.getByRole('link', { name })
    expect(link).toHaveAttribute('href', href)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    const glyph = link.querySelector('svg')!
    expect(glyph).toHaveAttribute('aria-hidden', 'true')
    expect(glyph.querySelector('path')!.getAttribute('d')!.length).toBeGreaterThan(50)
  }
})

it('groups them with the download link, by the summary line', () => {
  const download = screen.getByRole('link', { name: /download/i })
  const intro = download.closest('.hero__intro')!
  expect(intro.querySelector('[data-hero-summary]')).not.toBeNull()
  for (const [name] of LINKS) expect(intro).toContainElement(screen.getByRole('link', { name }))
})
