import { useEffect, type PointerEvent, type FocusEvent } from 'react'
import type { TileId } from '../content/types'
import { useStore } from '../state/store'

/**
 * A touch has no hover. When a finger lands on a tile it may crack, but nothing stays
 * hovered once it lifts: the tap also focuses the element, and that focus must not count
 * as a hover the way keyboard focus does. True from the moment a finger lands until the
 * tap's click (its last event), a cancel, or the next mouse or key input.
 */
let touching = false

/** Call once from each component with tiles: any key press ends a touch. */
export function useKeyEndsTouch() {
  useEffect(() => {
    const keyed = () => {
      touching = false
    }
    window.addEventListener('keydown', keyed, true)
    return () => window.removeEventListener('keydown', keyed, true)
  }, [])
}

/**
 * Hover handlers for one glass tile (an institution button or a social link): the
 * pointer or keyboard focus makes it `store.hoveredId`, while `can` says it may be.
 * Spread them onto the element; `onClick` is to be called from its own click handler.
 */
export function tileHover(id: TileId, can: (el: HTMLElement) => boolean) {
  const setHovered = useStore.getState().setHovered
  // only clear a hover that is still this tile's
  const leave = () => {
    if (useStore.getState().hoveredId === id) setHovered(null)
  }
  return {
    onClick: () => {
      touching = false
    },
    handlers: {
      onPointerEnter: (e: PointerEvent<HTMLElement>) => {
        touching = e.pointerType === 'touch'
        if (can(e.currentTarget)) setHovered(id, 'pointer')
      },
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        touching = e.pointerType === 'touch'
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'touch') leave()
      },
      onPointerCancel: () => {
        touching = false
        leave()
      },
      onPointerLeave: leave,
      onFocus: (e: FocusEvent<HTMLElement>) => {
        // a click focuses too: a tile already hovered by the pointer stays the pointer's
        if (touching || !can(e.currentTarget)) return
        if (useStore.getState().hoveredId !== id) setHovered(id, e.currentTarget.matches(':hover') ? 'pointer' : 'key')
      },
      onBlur: leave,
    },
  }
}
