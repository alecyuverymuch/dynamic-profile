import { useLayoutEffect, type RefObject } from 'react'
import { institutions } from '../content/resume'
import { dockProgress } from '../scene/explodeShown'
import { dockPosition, type HeroPixels } from '../scene/layout'
import { useStore } from '../state/store'
import type { RevealMode } from './useScrollTimeline'

/**
 * Where a tile is on its journey, as `data-dock-state` on the button:
 * - `ring`: in its ring slot (or its place in the static row), the hover border's tile
 * - `flight`: on its way (scroll mode only); takes no pointer input
 * - `docked`: in its panel's dock box, moving with the page like the panel; clickable
 * Only a tile on the ring is a tab stop.
 */
export type DockState = 'ring' | 'flight' | 'docked'

/** A dock box relative to the tile layer (the `nav`), and its edge. */
type Anchor = { x: number; y: number; size: number }

type Applied = { state?: DockState; position?: string; transform?: string }

/** Writes a tile's state and placement, touching only what changed. */
function place(el: HTMLElement, last: Applied, state: DockState, position: string, transform: string) {
  if (last.state !== state) {
    last.state = state
    el.dataset.dockState = state
    // off the ring a tile is no tab stop: the keyboard reaches its section's own heading and
    // content, not a copy of the way there that may be off screen
    el.tabIndex = state === 'ring' ? 0 : -1
    const id = el.dataset.icon
    // a tile that has left the ring is not the hover border's
    if (state !== 'ring' && useStore.getState().hoveredId === id) useStore.getState().setHovered(null)
  }
  if (last.position !== position) {
    last.position = position
    el.style.position = position
  }
  if (last.transform !== transform) {
    last.transform = transform
    el.style.transform = transform
  }
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`

/**
 * Moves the five tiles (the `[data-icon]` buttons in `nav`, in institution order) between
 * their ring slots and the dock boxes (`[data-dock="<id>"]`) in the section panels. One
 * element per institution makes the whole journey; only its `position` and `transform`
 * change.
 *
 * `scroll` mode: the tile's way is a function of `store.explode` (`dockProgress`). On the
 * ring and in flight it is `position: fixed`, at `dockPosition(ring, dock, t)` in
 * viewport pixels, scaled from the ring's tile size to the dock's. Docked, it is
 * `position: absolute` in the tile layer, which sits at the top left of the page, so it
 * scrolls with its panel natively, without a scroll handler.
 *
 * `observe` (reduced motion) and `static` (no canvas) modes: no flight. A tile switches
 * straight between its ring slot and its dock (index.css fades it in) as its dock box
 * comes wholly into view over the bottom of the viewport, and back as it leaves there.
 *
 * Dock boxes are measured with `getBoundingClientRect()`, relative to the tile layer, on
 * mount and whenever the page's layout may have moved them: a resize, the hero or the
 * sections changing size (an engagement opening), fonts loading.
 */
export function useIconDock(navRef: RefObject<HTMLElement | null>, at: HeroPixels | undefined, mode: RevealMode) {
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const tiles = institutions.map(({ id }) => nav.querySelector<HTMLElement>(`[data-icon="${id}"]`))
    const applied: Applied[] = tiles.map(() => ({}))
    let anchors: (Anchor | null)[] = tiles.map(() => null)
    /** The tile layer's top left, in page pixels. */
    let origin = { x: 0, y: 0 }
    /** Edge of a tile at rest. */
    let restSize = at?.tileSize ?? 0
    /** observe and static modes: whether each tile's panel has come up into view. */
    const reached = tiles.map(() => false)

    const measure = () => {
      const box = nav.getBoundingClientRect()
      origin = { x: box.left + window.scrollX, y: box.top + window.scrollY }
      anchors = institutions.map(({ id }) => {
        const dock = document.querySelector(`[data-dock="${id}"]`)
        if (!dock) return null
        const r = dock.getBoundingClientRect()
        return { x: r.left - box.left, y: r.top - box.top, size: r.width }
      })
      // the row's tiles are sized by CSS; offsetWidth ignores the transform
      if (!at) restSize = tiles.find(Boolean)?.offsetWidth ?? 0
    }

    const update = () => {
      const explode = useStore.getState().explode
      tiles.forEach((el, i) => {
        if (!el) return
        const anchor = anchors[i]
        const ring = at && { x: at.tiles[i].x - at.tileSize / 2, y: at.tiles[i].y - at.tileSize / 2 }
        const docked = (scale: number) => `translate(${px(anchor!.x)}, ${px(anchor!.y)}) scale(${scale})`
        const scaleTo = anchor && restSize > 0 ? anchor.size / restSize : 1

        if (mode !== 'scroll') {
          if (anchor && reached[i]) place(el, applied[i], 'docked', 'absolute', docked(scaleTo))
          else if (ring) place(el, applied[i], 'ring', 'absolute', `translate(${px(ring.x)}, ${px(ring.y)})`)
          else place(el, applied[i], 'ring', '', '')
          return
        }

        if (!ring) return
        const t = anchor ? dockProgress(i, explode) : 0
        if (anchor && t >= 1) {
          place(el, applied[i], 'docked', 'absolute', docked(scaleTo))
          return
        }
        // the dock box in viewport pixels, where the tile is now
        const target = anchor
          ? { x: origin.x + anchor.x - window.scrollX, y: origin.y + anchor.y - window.scrollY }
          : ring
        const p = dockPosition(ring, target, t)
        const scale = 1 + (scaleTo - 1) * t
        place(el, applied[i], t > 0 ? 'flight' : 'ring', 'fixed', `translate(${px(p.x)}, ${px(p.y)}) scale(${scale})`)
      })
    }

    const refresh = () => {
      measure()
      if (mode !== 'scroll') reach()
      update()
    }

    const unsubscribe =
      mode === 'scroll'
        ? useStore.subscribe((state, before) => {
            if (state.explode !== before.explode) update()
          })
        : () => {}

    // observe and static: a tile docks once its dock box is wholly above the viewport's
    // bottom edge. Read off the cached boxes on scroll: no layout reads.
    const reach = () => {
      const bottom = window.scrollY + window.innerHeight
      let changed = false
      anchors.forEach((anchor, i) => {
        const now = !!anchor && origin.y + anchor.y + anchor.size <= bottom + 0.5
        if (now !== reached[i]) changed = true
        reached[i] = now
      })
      if (changed) update()
    }
    if (mode !== 'scroll') window.addEventListener('scroll', reach, { passive: true })
    refresh()

    const sized = new ResizeObserver(refresh)
    for (const el of [document.getElementById('hero'), document.querySelector('main.sections')]) if (el) sized.observe(el)
    window.addEventListener('resize', refresh)
    let live = true
    document.fonts?.ready.then(() => live && refresh())

    return () => {
      live = false
      unsubscribe()
      window.removeEventListener('scroll', reach)
      sized.disconnect()
      window.removeEventListener('resize', refresh)
      tiles.forEach(el => {
        if (!el) return
        el.style.position = ''
        el.style.transform = ''
        el.removeAttribute('tabindex')
        delete el.dataset.dockState
      })
    }
  }, [navRef, at, mode])
}
