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
 * When the hero's other parts leave, and the sections arrive, as explosion progress. The
 * CSS fades read `stage` and `panels` from custom properties that Hero and App set from
 * here, so index.css holds no copy of these numbers.
 */
export const HERO_EXIT = {
  /** The hover border dissolves as soon as progress leaves 0 and is forced off here. */
  borderOff: 0.03,
  /** The summary line fades over this range, and is inert after it. The tiles stay: see `dock`. */
  stage: [0.03, 0.28],
  /** The dust lying on the glass goes with it. */
  dust: [0.02, 0.3],
  /**
   * The name starts to clear as the first shards lift off it and is gone before the
   * middle of the scroll, so the flight is not read as a name with glass in front of it.
   */
  name: [0.03, 0.45],
  /**
   * The point lights dim over this range, to nothing: with the glass gone, their pools on
   * the metal backing would read as glows behind the sections.
   */
  lamps: [0.4, 0.8],
  /** The section panels fade in over this range (`[data-reveal='scroll'] .section-panel`). */
  panels: [0.7, 0.9],
  /**
   * Each tile flies from its ring slot to its panel's dock over a range of its own. The
   * first panel is the one on screen as the hero ends: its tile flies in as the panel
   * rises and lands once the panel is fully shown. The other panels are still below the
   * fold, so their tiles leave first, one after another, heading down to their docks,
   * and are off screen before the first panel starts to show.
   */
  dock: {
    first: [0.52, 0.92],
    rest: [0.24, 0.62],
    /** Added to `rest` for each place in the leaving order. */
    stagger: 0.045,
    /**
     * The order the four lower panels' tiles leave in, as institution indices. Mostly the
     * deepest first, as it has the furthest to go. Carnegie Mellon goes before UW-Madison:
     * on a portrait ring UW's slot is straight above CMU's, and UW, dropping first, would
     * pass across the CMU tile still on the ring.
     */
    leaveOrder: [3, 4, 2, 1],
  },
} as const

/** 0 before `range`, 1 after it, smooth in between. */
function fadeIn([from, to]: readonly [number, number], progress: number): number {
  return 1 - fadeOut([from, to], progress)
}

/** The explosion range over which the tile at `index` (institution order) flies to its dock. */
export function dockRange(index: number): [number, number] {
  const { first, rest, stagger, leaveOrder } = HERO_EXIT.dock
  if (index === 0) return [first[0], first[1]]
  const place = (leaveOrder as readonly number[]).indexOf(index)
  // a tile the order does not name leaves after all those it does
  const shift = (place >= 0 ? place : Math.max(leaveOrder.length, index)) * stagger
  return [rest[0] + shift, rest[1] + shift]
}

/** How far the tile at `index` is on its way from the ring (0) to its dock (1). */
export function dockProgress(index: number, progress: number): number {
  return fadeIn(dockRange(index), progress)
}

/** 1 before `range`, 0 after it, smooth in between. */
export function fadeOut([from, to]: readonly [number, number], progress: number): number {
  const x = Math.min(1, Math.max(0, (progress - from) / (to - from)))
  return 1 - x * x * (3 - 2 * x)
}

/** Strength of the scene's point lights, as a share of P5's: 1 at rest, 0 once the glass is gone. */
export function lampLevel(progress: number): number {
  return fadeOut(HERO_EXIT.lamps, progress)
}
