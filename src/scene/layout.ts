/** Camera shared by the scene and by anything that maps pixels to world units. */
export const CAMERA = { fov: 35, z: 120 }

type Size = { width: number; height: number }
type Point = [number, number]

/** World units visible at z=0 for a viewport of the given pixel size. */
export function worldSize(viewport: Size): Size {
  const height = 2 * Math.tan((CAMERA.fov * Math.PI) / 360) * CAMERA.z
  return { width: height * (viewport.width / viewport.height), height }
}

/** CSS pixels per world unit at z=0. */
export function pixelsPerUnit(viewport: Size): number {
  return viewport.height / worldSize(viewport).height
}

/** A point in world units at z=0 (origin at the centre, y up) as CSS pixels from the top left. */
export function toPixels(viewport: Size, [x, y]: Point): Point {
  const k = pixelsPerUnit(viewport)
  return [viewport.width / 2 + x * k, viewport.height / 2 - y * k]
}

/** Ring radius and tile edge where the ring is not squeezed by a narrow viewport. */
export const RING = 15
export const TILE = 7

/** The name's plane lies this far behind the pane's origin, on the mirror. */
export const NAME_Z = -2.4
/** How much larger than it looks something at NAME_Z has to be drawn. */
const NAME_DEPTH = (CAMERA.z - NAME_Z) / CAMERA.z

/**
 * Ink box of the name texture at scale 1, in world units: measured from the pixels drawn
 * by NameType (1618 x 869 of its 2048 x 1024 canvas, which covers 96 x 48 units). The
 * ink is centred on the plane.
 */
export const NAME_INK = { width: 75.84, height: 40.73 }

/** Pane rotation, in radians, per unit of pointer travel (-1..1) about each axis. */
export const TILT = { x: 0.16, y: 0.22 }
/** Amplitude of the idle drift added on top. */
export const IDLE_TILT = { x: 0.02, y: 0.03 }
/** The furthest the pane ever turns: pointer in a corner at the peak of the drift. */
export const MAX_TILT = { x: TILT.x + IDLE_TILT.x, y: TILT.y + IDLE_TILT.y }

/**
 * `count` points evenly spaced on a circle about the origin: the first straight up, the
 * rest clockwise as seen on screen (y up).
 */
export function ringPositions(count: number, radius: number): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = Math.PI / 2 - (i * 2 * Math.PI) / count
    return [radius * Math.cos(angle), radius * Math.sin(angle)]
  })
}

type XY = { x: number; y: number }

/**
 * Where a tile flying from its ring slot to its dock is at `t` (0..1, clamped): `ring` at
 * 0, `anchor` at 1, both in the same pixel space. Sideways it moves early (ease-out),
 * vertically late (ease-in), so a tile reaches its panel's left column before it drops
 * onto the dock, rather than cutting across the panel's heading. Each coordinate only
 * ever closes on the anchor, so the distance to it never grows.
 */
export function dockPosition(ring: XY, anchor: XY, t: number): XY {
  const k = Math.min(1, Math.max(0, t))
  const across = 1 - (1 - k) * (1 - k)
  const down = k * k
  if (k === 0) return { x: ring.x, y: ring.y }
  if (k === 1) return { x: anchor.x, y: anchor.y }
  return { x: ring.x + (anchor.x - ring.x) * across, y: ring.y + (anchor.y - ring.y) * down }
}

export interface HeroLayout {
  /** Where the glass was struck: the pane's origin and the centre of the icon ring. */
  impact: Point
  /** Centre of the name's ink box as it appears at rest. */
  namePos: Point
  ringRadius: number
  /** Multiplies NAME_INK: the size the name appears at rest. */
  nameScale: number
  /** Edge of one square icon tile. */
  tileSize: number
}

export interface Box {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/**
 * Where the name's ink box appears, in world units at z=0, when the pane is turned by
 * `rotation` (radians about x and y, as set on the pane group) about the impact point.
 */
export function tiltedNameBox(layout: HeroLayout, rotation: { x: number; y: number }): Box {
  const [ix, iy] = layout.impact
  const w = (NAME_INK.width * layout.nameScale) / 2
  const h = (NAME_INK.height * layout.nameScale) / 2
  const cx = Math.cos(rotation.x)
  const sx = Math.sin(rotation.x)
  const cy = Math.cos(rotation.y)
  const sy = Math.sin(rotation.y)
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (const [u, v] of [
    [-w, -h],
    [w, -h],
    [-w, h],
    [w, h],
  ]) {
    // the corner in the pane's own space
    const px = (layout.namePos[0] + u) * NAME_DEPTH - ix
    const py = (layout.namePos[1] + v) * NAME_DEPTH - iy
    // Euler XYZ, as three.js applies it: about y first, then about x
    const x1 = px * cy + NAME_Z * sy
    const z1 = -px * sy + NAME_Z * cy
    const y2 = py * cx - z1 * sx
    const z2 = py * sx + z1 * cx
    const seen = CAMERA.z / (CAMERA.z - z2)
    const x = (x1 + ix) * seen
    const y = (y2 + iy) * seen
    box.minX = Math.min(box.minX, x)
    box.maxX = Math.max(box.maxX, x)
    box.minY = Math.min(box.minY, y)
    box.maxY = Math.max(box.maxY, y)
  }
  return box
}

/** Where the name's plane goes inside the pane group, and its scale, for a layout. */
export function namePlacement(layout: HeroLayout): { position: [number, number, number]; scale: number } {
  return {
    position: [
      layout.namePos[0] * NAME_DEPTH - layout.impact[0],
      layout.namePos[1] * NAME_DEPTH - layout.impact[1],
      NAME_Z,
    ],
    scale: layout.nameScale * NAME_DEPTH,
  }
}

/** Clear space kept at the viewport's edge, in world units; less on very narrow screens. */
const EDGE = 3
/** Space between the ring's tiles and the name. */
const GAP = 2.5
/** The name never comes closer than this to the edge, even at full tilt. */
const TILT_EDGE = 0.75
/**
 * Room kept for the summary line and the download link, in CSS pixels, under the lowest
 * the name's ink ever reaches as the pane tilts: beside the ring, one row with the link
 * after the line; under it, three lines with the link below.
 */
const SUMMARY_ROOM = { beside: 56, stacked: 132 }
/** The name is at most this share of the viewport's height. */
const NAME_MAX_HEIGHT = 0.56
/** Side by side: the share of spare width left outside the name and outside the ring, in order of preference. */
const SPARE_SHARES = [0.3, 0.15, 0]
const SIN_72 = Math.sin((72 * Math.PI) / 180)
const COS_36 = Math.cos((36 * Math.PI) / 180)

const TILT_CORNERS = [-1, 1].flatMap(x => [-1, 1].map(y => ({ x: x * MAX_TILT.x, y: y * MAX_TILT.y })))

/**
 * Moves the name right and up until, at every pane tilt, it stays inside the viewport and
 * above `floor`. Returns null if that cannot be done without its ink passing `maxRight`
 * or `maxTop` at rest.
 */
function settle(layout: HeroLayout, half: Size, floor: number, maxRight: number, maxTop: number): HeroLayout | null {
  let out = layout
  const reach = () => TILT_CORNERS.map(r => tiltedNameBox(out, r))
  // Up first: the lower the name, the further its side of the pane swings out, so the
  // sideways move is only known once the height is.
  for (const axis of [1, 0] as const) {
    for (let i = 0; ; i++) {
      const boxes = reach()
      const short =
        axis === 1
          ? floor - Math.min(...boxes.map(b => b.minY))
          : -half.width + TILT_EDGE - Math.min(...boxes.map(b => b.minX))
      if (short <= 0) break
      if (i === 8) return null
      const namePos: Point = [out.namePos[0], out.namePos[1]]
      namePos[axis] += short * 1.05
      out = { ...out, namePos }
    }
  }
  if (out.namePos[0] + (NAME_INK.width * out.nameScale) / 2 > maxRight) return null
  if (out.namePos[1] + (NAME_INK.height * out.nameScale) / 2 > maxTop) return null
  const inside = reach().every(
    b => b.maxX <= half.width - TILT_EDGE && b.maxY <= half.height - TILT_EDGE && b.minY >= floor - 1e-6,
  )
  return inside ? out : null
}

/**
 * The hero's composition for a viewport (CSS pixels), in world units at z=0.
 *
 * Wide viewports: the name low on the left, the ring up on the right, side by side.
 * Narrow ones: the ring on top, to the right as far as it fits, the name under it across
 * the width. Whichever gives the larger name is used. On every viewport the name's ink
 * and all five tiles are inside the view, no tile touches the name, and the name stays
 * inside the view when the pane tilts as far as it can.
 */
export function heroLayout(viewport: Size): HeroLayout {
  const world = worldSize(viewport)
  const half = { width: world.width / 2, height: world.height / 2 }
  const unit = 1 / pixelsPerUnit(viewport)
  const edge = Math.min(EDGE, world.width * 0.06)

  // the ring shrinks only if the viewport is narrower than the ring itself
  const fit = Math.min(1, (world.width - 2 * edge) / (2 * (RING * SIN_72 + TILE / 2)))
  const ringRadius = RING * fit
  const tileSize = TILE * fit
  const ring = {
    halfWidth: ringRadius * SIN_72 + tileSize / 2,
    up: ringRadius + tileSize / 2,
    down: ringRadius * COS_36 + tileSize / 2,
  }
  const impactY = half.height - edge - ring.up
  const base = { ringRadius, tileSize }

  const beside = (): HeroLayout | null => {
    const floor = -half.height + SUMMARY_ROOM.beside * unit
    const ringRight = half.width - edge
    for (let s = Math.min(1, (NAME_MAX_HEIGHT * world.height) / NAME_INK.height); s > 0.05; s *= 0.98) {
      const w = NAME_INK.width * s
      const h = NAME_INK.height * s
      const spare = world.width - 2 * edge - w - GAP - 2 * ring.halfWidth
      if (spare < 0) continue
      // spare width goes outside the name and the ring; less of it if the tilt needs the room
      for (const share of SPARE_SHARES) {
        const impact: Point = [ringRight - ring.halfWidth - spare * share, impactY]
        const left = -half.width + edge + spare * share
        const layout = { ...base, impact, namePos: [left + w / 2, floor + h / 2] as Point, nameScale: s }
        const settled = settle(layout, half, floor, impact[0] - ring.halfWidth - GAP, half.height - edge)
        if (settled) return settled
      }
    }
    return null
  }

  const stacked = (): HeroLayout | null => {
    const impact: Point = [Math.min(half.width - edge - ring.halfWidth, world.width * 0.14), impactY]
    const ceiling = impactY - ring.down - GAP
    const floor = -half.height + SUMMARY_ROOM.stacked * unit
    const widest = (world.width - 2 * edge) / NAME_INK.width
    for (let s = Math.min(widest, (ceiling - floor) / NAME_INK.height); s > 0.05; s *= 0.98) {
      const w = NAME_INK.width * s
      const h = NAME_INK.height * s
      const layout = {
        ...base,
        impact,
        namePos: [-half.width + edge + w / 2, floor + h / 2] as Point,
        nameScale: s,
      }
      const settled = settle(layout, half, floor, half.width - edge, ceiling)
      if (settled) return settled
    }
    return null
  }

  const a = beside()
  const b = stacked()
  if (a && (!b || a.nameScale >= b.nameScale)) return a
  // every viewport with room for the ring has room for a name under it
  return b ?? a ?? { ...base, impact: [0, impactY], namePos: [0, -half.height / 2], nameScale: 0.1 }
}

/** The hero's composition in CSS pixels from the viewport's top left. */
export interface HeroPixels {
  /** Centre of the ring. */
  impact: { x: number; y: number }
  ringRadius: number
  /** Edge of one tile. */
  tileSize: number
  /** Tile centres, in institution order: the first on top, then clockwise. */
  tiles: { x: number; y: number }[]
  /** The name's ink box at rest. */
  name: { left: number; top: number; right: number; bottom: number }
  /** Everything the name's ink can cover as the pane tilts. */
  nameReach: { left: number; top: number; right: number; bottom: number }
}

/** `heroLayout` for a viewport, converted to CSS pixels, with a centre for each of `count` tiles. */
export function heroPixels(viewport: Size, count = 5): HeroPixels {
  const layout = heroLayout(viewport)
  const k = pixelsPerUnit(viewport)
  const [x, y] = toPixels(viewport, layout.impact)
  const [nx, ny] = toPixels(viewport, layout.namePos)
  const w = (NAME_INK.width * layout.nameScale * k) / 2
  const h = (NAME_INK.height * layout.nameScale * k) / 2
  const reach = [{ x: 0, y: 0 }, ...TILT_CORNERS].map(r => tiltedNameBox(layout, r))
  const [reachLeft, reachTop] = toPixels(viewport, [
    Math.min(...reach.map(b => b.minX)),
    Math.max(...reach.map(b => b.maxY)),
  ])
  const [reachRight, reachBottom] = toPixels(viewport, [
    Math.max(...reach.map(b => b.maxX)),
    Math.min(...reach.map(b => b.minY)),
  ])
  return {
    impact: { x, y },
    ringRadius: layout.ringRadius * k,
    tileSize: layout.tileSize * k,
    tiles: ringPositions(count, layout.ringRadius).map(([dx, dy]) => ({ x: x + dx * k, y: y - dy * k })),
    name: { left: nx - w, top: ny - h, right: nx + w, bottom: ny + h },
    nameReach: { left: reachLeft, top: reachTop, right: reachRight, bottom: reachBottom },
  }
}
