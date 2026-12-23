import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useEffect } from 'react'
import { HERO_EXIT } from '../scene/explodeShown'
import { useStore, type Tier } from '../state/store'

gsap.registerPlugin(ScrollTrigger)

/**
 * How the section panels (`.section-panel`) become visible. Put it on an ancestor of the
 * panels as `data-reveal`; index.css does the rest.
 * - `scroll`: the glass flies apart as the hero scrolls. A panel's opacity follows the
 *   `--explode` custom property on `<html>`: 0 until 0.7, 1 from 0.9 (`HERO_EXIT.panels`,
 *   passed to CSS by App). While it is 0 the panels take no pointer input, which CSS cannot read off the property: this hook sets
 *   `data-panels-shown` on `<html>` once it is past 0.7.
 * - `observe`: reduced motion. A panel fades in over 200 ms when it enters the viewport
 *   (this hook gives it the class `is-in-view`).
 * - `static`: no canvas. Panels are simply visible.
 */
export type RevealMode = 'scroll' | 'observe' | 'static'

export function revealMode(tier: Tier, reducedMotion: boolean): RevealMode {
  if (reducedMotion) return 'observe'
  return tier === 'none' ? 'static' : 'scroll'
}

/** The class `useScrollTimeline` adds to a `.section-panel` once it has entered the viewport. */
export const IN_VIEW_CLASS = 'is-in-view'

/** Explosion progress above which a panel is no longer fully transparent: see index.css. */
export const PANELS_FROM = HERO_EXIT.panels[0]
/** The attribute on `<html>` that says so, in `scroll` mode. */
const PANELS_SHOWN = 'data-panels-shown'

/** How far the hero has been scrolled out through the top of the viewport, 0..1. */
function heroProgress(hero: Element): number {
  const { top, height } = hero.getBoundingClientRect()
  return height > 0 ? Math.min(1, Math.max(0, -top / height)) : 0
}

/** The element id a URL fragment names; '' if none, or if it cannot be decoded. */
export function fragmentId(hash: string): string {
  try {
    return decodeURIComponent(hash.replace(/^#/, ''))
  } catch {
    // a malformed escape: open as if there were no fragment
    return ''
  }
}

let placed = false
const SCROLL_KEY = 'scroll-y'

/**
 * Puts the page where it should open, once, after React has rendered the sections: on a
 * reload or back/forward, where it was left; otherwise, or if that was not saved, at the
 * URL's fragment (the browser looked for it before its target existed). The browser's own
 * restoration is switched off: it races the first render and sometimes leaves the page at
 * the top.
 */
function placePage() {
  if (placed) return
  placed = true
  history.scrollRestoration = 'manual'
  const save = () => {
    try {
      sessionStorage.setItem(SCROLL_KEY, String(window.scrollY))
    } catch {
      // storage unavailable: a reload opens at the top
    }
  }
  window.addEventListener('pagehide', save)
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (navigation?.type === 'reload' || navigation?.type === 'back_forward') {
    let saved: string | null = null
    try {
      saved = sessionStorage.getItem(SCROLL_KEY)
    } catch {
      // storage unavailable: the fragment, if any, is the next best thing
    }
    if (saved) {
      window.scrollTo({ top: Number(saved), behavior: 'instant' })
      return
    }
  }
  const id = fragmentId(window.location.hash)
  if (id) document.getElementById(id)?.scrollIntoView()
}

/**
 * Drives `store.explode` from the page's scroll position. Mount once, in <App>, which
 * must render `#hero` and the section panels in the same commit.
 *
 * `scroll` mode: one ScrollTrigger over `#hero`, from its top at the top of the viewport
 * to its bottom at the top of the viewport; `explode` is its progress, also on refresh,
 * which is what makes a reload or a deep link open in the right state. The value is
 * mirrored to `--explode` on `<html>` for CSS.
 *
 * `observe` mode (reduced motion): no trigger. `explode` stays 0 while any of the hero is
 * on screen and is 1 once it has scrolled out, and each `.section-panel` gets
 * `IN_VIEW_CLASS` when it enters the viewport.
 *
 * `static` mode (no canvas): `explode` stays 0.
 */
export function useScrollTimeline(): void {
  const mode = useStore(s => revealMode(s.tier, s.reducedMotion))

  useEffect(() => {
    const hero = document.getElementById('hero')
    const { setExplode } = useStore.getState()
    placePage()
    if (!hero || mode === 'static') return

    if (mode === 'observe') {
      const heroWatch = new IntersectionObserver(([entry]) => setExplode(entry.isIntersecting ? 0 : 1))
      heroWatch.observe(hero)
      const panelWatch = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add(IN_VIEW_CLASS)
          panelWatch.unobserve(entry.target)
        }
      })
      const panels = document.querySelectorAll('.section-panel')
      panels.forEach(panel => panelWatch.observe(panel))
      return () => {
        heroWatch.disconnect()
        panelWatch.disconnect()
        panels.forEach(panel => panel.classList.remove(IN_VIEW_CLASS))
        setExplode(0)
      }
    }

    const root = document.documentElement
    const mirror = (explode: number) => {
      root.style.setProperty('--explode', explode.toFixed(4))
      root.toggleAttribute(PANELS_SHOWN, explode > PANELS_FROM)
    }
    const unsubscribe = useStore.subscribe((state, before) => {
      if (state.explode !== before.explode) mirror(state.explode)
    })
    const trigger = ScrollTrigger.create({
      trigger: hero,
      start: 'top top',
      end: 'bottom top',
      onUpdate: self => setExplode(self.progress),
      onRefresh: self => setExplode(self.progress),
    })
    // the trigger's first refresh may wait for the page to finish loading
    setExplode(heroProgress(hero))
    mirror(useStore.getState().explode)
    return () => {
      trigger.kill()
      unsubscribe()
      root.style.removeProperty('--explode')
      root.removeAttribute(PANELS_SHOWN)
      setExplode(0)
    }
  }, [mode])
}
