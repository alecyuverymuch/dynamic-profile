/**
 * The landscape behind the sections and the point that walks down it. Positions are
 * screen-normalised (x and y in [0, 1], y down); distances are measured in screen
 * heights, so x is scaled by aspect = width / height. No three.js or DOM here: the
 * shader mirrors `height`.
 */

/** A Gaussian dip in the terrain. A bump is a well with negative depth. */
export interface Well {
  x: number
  y: number
  depth: number
  radius: number
}

export interface Terrain {
  wells: Well[]
}

interface Viewport {
  width: number
  height: number
}

export const WELL_COUNT = 6
export const BUMP_COUNT = 2
export const SETTLE_SECONDS = 2.5
export const CROSSFADE_SECONDS = 3
export const TRAIL_SECONDS = 2

/** Width of the section column, and the narrowest margin beside it worth keeping to. */
const COLUMN = 960
const MIN_MARGIN = 120

/** Top speed of the point, in screen heights a second. */
const SPEED = 0.04
/** Below this slope the point slows in proportion, easing into the minimum. */
const EASE_SLOPE = 0.5

/** Opacity of the layer for the explosion's drawn progress. */
export function descentFade(shown: number): number {
  const t = Math.min(1, Math.max(0, (shown - 0.85) / 0.15))
  return t * t * (3 - 2 * t)
}

/** Pixel width of each margin beside the section column. */
export function sideMargin(viewportWidth: number): number {
  return (viewportWidth - Math.min(COLUMN, viewportWidth - 24)) / 2
}

const between = (rand: () => number, min: number, max: number) => min + rand() * (max - min)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** The x range for wells and starts on the left (or right) side: a margin, or anywhere on phones. */
function xBand(viewport: Viewport, left: boolean): [number, number] {
  const margin = sideMargin(viewport.width)
  if (margin < MIN_MARGIN) return [0.1, 0.9]
  const m = margin / viewport.width
  return left ? [0.15 * m, 0.85 * m] : [1 - 0.85 * m, 1 - 0.15 * m]
}

/**
 * On phones the wells lie behind the panels, not beside them: broader and shallower, so
 * fewer contour rings fall in the gaps between panels.
 */
const PHONE_WELL = { depth: 0.55, radius: 1.4 }

export function pickTerrain(rand: () => number, viewport: Viewport): Terrain {
  const wells: Well[] = []
  const phone = sideMargin(viewport.width) < MIN_MARGIN
  const depthScale = phone ? PHONE_WELL.depth : 1
  const radiusScale = phone ? PHONE_WELL.radius : 1
  for (let i = 0; i < WELL_COUNT; i++) {
    const x = between(rand, ...xBand(viewport, rand() < 0.5))
    const depth = between(rand, 0.6, 1) * depthScale
    wells.push({ x, y: between(rand, 0.1, 0.9), depth, radius: between(rand, 0.18, 0.28) * radiusScale })
  }
  for (let i = 0; i < BUMP_COUNT; i++) {
    wells.push({ x: rand(), y: rand(), depth: -between(rand, 0.1, 0.25), radius: between(rand, 0.12, 0.2) })
  }
  return { wells }
}

/**
 * A point on the slope of one of the wells, above or below it: the margins are too
 * narrow to start far to the side, and far from every well there is no slope to follow.
 */
export function pickStart(rand: () => number, viewport: Viewport, terrain: Terrain): { x: number; y: number } {
  const deep = terrain.wells.filter((w) => w.depth > 0)
  const well = deep[Math.floor(rand() * deep.length)]
  const aspect = viewport.width / viewport.height
  const [min, max] = xBand(viewport, well.x < 0.5)
  const x = clamp(well.x + (between(rand, -0.5, 0.5) * well.radius) / aspect, min, max)
  const offset = between(rand, 0.8, 1.2) * well.radius * (rand() < 0.5 ? -1 : 1)
  const y = well.y + offset
  return { x, y: y >= 0.05 && y <= 0.95 ? y : well.y - offset }
}

export function height(terrain: Terrain, x: number, y: number, aspect: number): number {
  let h = 0
  for (const w of terrain.wells) {
    const dx = (x - w.x) * aspect
    const dy = y - w.y
    h -= w.depth * Math.exp(-(dx * dx + dy * dy) / (w.radius * w.radius))
  }
  return h
}

/** Partial derivatives of `height` with respect to the normalised x and y. */
export function gradient(terrain: Terrain, x: number, y: number, aspect: number): [number, number] {
  let gx = 0
  let gy = 0
  for (const w of terrain.wells) {
    const dx = (x - w.x) * aspect
    const dy = y - w.y
    const r2 = w.radius * w.radius
    const k = ((2 * w.depth) / r2) * Math.exp(-(dx * dx + dy * dy) / r2)
    gx += k * dx * aspect
    gy += k * dy
  }
  return [gx, gy]
}

/** Both terrains must list their wells in the same order, as `pickTerrain` does. */
export function blendTerrain(a: Terrain, b: Terrain, t: number): Terrain {
  const mix = (from: number, to: number) => from * (1 - t) + to * t
  return {
    wells: a.wells.map((w, i) => ({
      x: mix(w.x, b.wells[i].x),
      y: mix(w.y, b.wells[i].y),
      depth: mix(w.depth, b.wells[i].depth),
      radius: mix(w.radius, b.wells[i].radius),
    })),
  }
}

/**
 * One step straight downhill as seen on screen (across the contour lines). `moved` is
 * the distance travelled in screen heights.
 */
export function stepPoint(
  p: { x: number; y: number },
  terrain: Terrain,
  aspect: number,
  dt: number,
): { x: number; y: number; moved: number } {
  const [gx, gy] = gradient(terrain, p.x, p.y, aspect)
  // The slope per screen height, the same in both directions.
  const sx = gx / aspect
  const slope = Math.hypot(sx, gy)
  if (slope === 0) return { x: p.x, y: p.y, moved: 0 }
  const moved = SPEED * dt * Math.min(1, slope / EASE_SLOPE)
  return { x: p.x - (moved * sx) / slope / aspect, y: p.y - (moved * gy) / slope, moved }
}
