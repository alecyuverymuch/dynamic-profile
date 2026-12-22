import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InstitutionId } from '../../src/content/types'
import { scrollToSection } from '../../src/scroll/scrollToSection'
import { useStore } from '../../src/state/store'

describe('scrollToSection', () => {
  let scrollIntoView: ReturnType<typeof vi.fn>

  beforeEach(() => {
    document.body.innerHTML = `
      <section id="section-accenture"><h2>Accenture</h2></section>
      <section id="section-cmu"><h2>Carnegie Mellon University</h2></section>`
    scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView as unknown as Element['scrollIntoView']
    useStore.getState().setReducedMotion(false)
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('scrolls smoothly to the section', () => {
    scrollToSection('cmu')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView.mock.instances[0]).toBe(document.getElementById('section-cmu'))
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('jumps instantly under reduced motion', () => {
    useStore.getState().setReducedMotion(true)
    scrollToSection('cmu')
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
  })

  it("moves focus to the section's heading without a second scroll", () => {
    const h2 = document.querySelector<HTMLElement>('#section-cmu h2')!
    const focus = vi.spyOn(h2, 'focus')
    scrollToSection('cmu')
    expect(document.activeElement).toBe(h2)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it('is a no-op for an id with no section', () => {
    expect(() => scrollToSection('uw')).not.toThrow()
    expect(() => scrollToSection('nope' as InstitutionId)).not.toThrow()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})
