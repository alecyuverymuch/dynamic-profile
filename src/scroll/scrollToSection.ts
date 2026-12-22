import type { InstitutionId } from '../content/types'
import { useStore } from '../state/store'

declare global {
  interface Window {
    /** DEV only: the id last passed to scrollToSection. */
    __lastScroll?: string
  }
}

/** The element id of an institution's section. */
export const sectionId = (id: InstitutionId): string => `section-${id}`

/**
 * Scrolls to an institution's section (`#section-<id>`) and moves keyboard focus to its
 * heading, so the next Tab continues from there. Smooth, or instant under reduced
 * motion. Does nothing if the section is not in the page.
 */
export function scrollToSection(id: InstitutionId): void {
  if (import.meta.env.DEV) window.__lastScroll = id
  const section = document.getElementById(sectionId(id))
  if (!section) return
  section.scrollIntoView({ behavior: useStore.getState().reducedMotion ? 'auto' : 'smooth', block: 'start' })
  const heading = section.querySelector<HTMLElement>('h2')
  if (!heading) return
  // a heading takes focus only once it is focusable; -1 keeps it out of the tab order
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
  // the smooth scroll above is already on its way: focusing must not jump there first
  heading.focus({ preventScroll: true })
}
