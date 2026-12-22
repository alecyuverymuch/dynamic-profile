/**
 * The explosion as it is drawn. `store.explode` is where the scroll position says it
 * should be; `value` follows it with a short lag, so wheel steps do not jerk the glass.
 * Advanced once per frame by <Pane>, before anything reads it. Mutable on purpose:
 * everything in the canvas reads it inside `useFrame`, never through React.
 */
export const explodeShown = {
  value: 0,
  /**
   * True until the shards have been drawn once. While it is, `value` is set straight to
   * the store's, so a reload or a deep link opens on the right frame instead of replaying
   * the flight.
   */
  snap: true,
}

/**
 * When the hero's other parts leave, as explosion progress. The DOM parts (tiles and
 * summary line) fade in CSS: keep `.hero--scroll .hero-stage` in index.css in step with
 * `stage`. The section panels appear from 0.7 (see index.css, `.section-panel`).
 */
export const HERO_EXIT = {
  /** The hover border dissolves as soon as progress leaves 0 and is forced off here. */
  borderOff: 0.03,
  /** The tiles and the summary line fade over this range, and are inert after it. */
  stage: [0.03, 0.28],
  /** The dust lying on the glass goes with it. */
  dust: [0.02, 0.3],
  /** The name is left in the clear once the glass has lifted, then dims out. */
  name: [0.46, 0.66],
  /** The point lights dim over this range, to `lampsTo` of their strength. */
  lamps: [0.5, 0.9],
  lampsTo: 0.3,
} as const

/** 1 before `range`, 0 after it, smooth in between. */
export function fadeOut([from, to]: readonly [number, number], progress: number): number {
  const x = Math.min(1, Math.max(0, (progress - from) / (to - from)))
  return 1 - x * x * (3 - 2 * x)
}
