/** Fracture maths for the cracking tiles. Tile space: a square of half-width 1 on the origin, y up. */

/** A point or direction in tile space. */
export type V = { x: number; y: number }

/** Corner radius in half-widths: the HTML tile's `border-radius: calc(var(--tile) * 0.1)`. */
export const TILE_CORNER = 0.2

/** Alec's values: face roughness, fracture density and how far the pieces separate. */
export const CRACK = { frost: 0.25, pieces: 1, spread: 1 }

/**
 * Durations in seconds: the crack's run, the pieces settling, the edge flash and the frost
 * returning. `edgeFlash` is the edge glow's emissive intensity, from and to.
 */
export const CRACK_TIMING = { runS: 0.34, settleS: 0.6, edgeFlash: [1.1, 0.12], flashS: 0.7, mendFrostS: 0.55 } as const

/** One piece of a cracked tile, with its way out from the strike. */
export type Piece = { polygon: V[]; centroid: V; dir: V; distance: number }

/** The tile's outline: a rounded square, counter-clockwise, convex. */
export function tileOutline(segments = 6): V[] {
  const pts: V[] = []
  const c = 1 - TILE_CORNER
  const corners: [number, number, number][] = [
    [c, c, 0],
    [-c, c, Math.PI / 2],
    [-c, -c, Math.PI],
    [c, -c, (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, a0] of corners)
    for (let i = 0; i <= segments; i++) {
      const a = a0 + (i / segments) * (Math.PI / 2)
      pts.push({ x: cx + Math.cos(a) * TILE_CORNER, y: cy + Math.sin(a) * TILE_CORNER })
    }
  return pts
}

const OUTLINE = tileOutline()

const clamp = (v: number, limit: number) => Math.min(limit, Math.max(-limit, v))

/** Where the pointer crossed into the tile: the nearest point on its edge, and the inward normal. */
export function entryFrom(p: V): { entry: V; dir: V } {
  if (Math.abs(p.x) > Math.abs(p.y)) {
    const s = Math.sign(p.x) || 1
    return { entry: { x: s, y: clamp(p.y, 0.75) }, dir: { x: -s, y: 0 } }
  }
  const s = Math.sign(p.y) || 1
  return { entry: { x: clamp(p.x, 0.75), y: s }, dir: { x: 0, y: -s } }
}

/**
 * The strike for a pointer that moved from `from` to `to` (tile space) and is now on the
 * tile: where that step crossed the tile's edge. The pointer is sampled once a frame, so
 * by the time a hover is seen it is already inside, and the nearest edge to that point
 * can be the wrong one near a corner. If `from` was already inside, `to` decides.
 */
export function entryAlong(from: V, to: V): { entry: V; dir: V } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  // Liang-Barsky: the step's parameter where it enters the square [-1, 1]²
  let t0 = 0
  let t1 = 1
  for (const [p, q] of [
    [-dx, from.x + 1],
    [dx, 1 - from.x],
    [-dy, from.y + 1],
    [dy, 1 - from.y],
  ]) {
    if (p === 0) {
      if (q < 0) return entryFrom(to)
    } else {
      const r = q / p
      if (p < 0) t0 = Math.max(t0, r)
      else t1 = Math.min(t1, r)
    }
  }
  if (t0 === 0 || t0 > t1) return entryFrom(to)
  return entryFrom({ x: from.x + dx * t0, y: from.y + dy * t0 })
}

/** The strike for keyboard focus: the top edge's centre, heading down. */
export function topEntry(): { entry: V; dir: V } {
  return { entry: { x: 0, y: 1 }, dir: { x: 0, y: -1 } }
}

/** Keeps the part of a polygon where n·p <= c. */
function clip(poly: V[], nx: number, ny: number, c: number): V[] {
  const out: V[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const da = nx * a.x + ny * a.y - c
    const db = nx * b.x + ny * b.y - c
    if (da <= 0) out.push(a)
    if (da <= 0 !== db <= 0) {
      const t = da / (da - db)
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
  }
  return out
}

/** Signed area: positive when counter-clockwise. */
function area(poly: V[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

/** The mean of the corners. */
function centroid(poly: V[]): V {
  let x = 0
  let y = 0
  for (const p of poly) {
    x += p.x
    y += p.y
  }
  return { x: x / poly.length, y: y / poly.length }
}

/** Keeps the part of any polygon inside the convex outline. */
function clipToOutline(poly: V[]): V[] {
  let out = poly
  for (let i = 0; i < OUTLINE.length && out.length > 2; i++) {
    const a = OUTLINE[i]
    const b = OUTLINE[(i + 1) % OUTLINE.length]
    // outward normal of a counter-clockwise edge
    const nx = b.y - a.y
    const ny = -(b.x - a.x)
    out = clip(out, nx, ny, nx * a.x + ny * a.y)
  }
  return out
}

/** Drops corners that sit on the one before, including last on first. */
function dedupe(poly: V[]): V[] {
  const out: V[] = []
  for (const p of poly) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-4) out.push(p)
  }
  if (out.length > 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < 1e-4) out.pop()
  return out
}

/**
 * Pieces of a strike at `entry` (on the edge) heading `dir` (inward), the way struck
 * glass breaks: long radial cracks fanning out from the point, crossed by a few broken
 * rings, small pieces near the point and long shards further in. Neighbouring pieces
 * share corners, so the pieces close up exactly. The same `random` sequence gives the
 * same crack.
 */
export function fracture(entry: V, dir: V, options: { pieces?: number; random: () => number }): Piece[] {
  const { pieces = CRACK.pieces, random } = options
  const base = Math.atan2(dir.y, dir.x)
  const sectors = Math.max(4, Math.round(8 * pieces))
  const fan = (200 * Math.PI) / 180
  const radii = [0, 0.2, 0.46, 0.84, 1.32, 1.95, 3.0]
  // ray angles, uneven
  const rays: number[] = []
  for (let i = 0; i <= sectors; i++) {
    const even = base - fan / 2 + (i / sectors) * fan
    rays.push(i === 0 || i === sectors ? even : even + (random() - 0.5) * (fan / sectors) * 0.7)
  }
  // corner grid: ring k, ray i; each ray wanders a little as it goes
  const grid: V[][] = radii.map((r, k) =>
    rays.map(a => {
      if (k === 0) return { ...entry }
      const rr = r * (k === radii.length - 1 ? 1 : 0.86 + random() * 0.28)
      const aa = a + (random() - 0.5) * 0.12
      return { x: entry.x + Math.cos(aa) * rr, y: entry.y + Math.sin(aa) * rr }
    }),
  )
  const result: Piece[] = []
  for (let i = 0; i < sectors; i++) {
    let k = 0
    while (k < radii.length - 1) {
      // rings are broken: a piece often runs across one, which makes the long shards
      const span = k > 0 && k < radii.length - 2 && random() < 0.45 * (2 - pieces * 0.5) ? 2 : 1
      const top = Math.min(k + span, radii.length - 1)
      const poly: V[] = [grid[k][i], grid[k][i + 1]]
      for (let m = k + 1; m <= top; m++) poly.push(grid[m][i + 1])
      for (let m = top; m >= k + 1; m--) poly.push(grid[m][i])
      k = top
      const cell = dedupe(clipToOutline(dedupe(poly)))
      const size = area(cell)
      if (cell.length <= 2 || Math.abs(size) <= 0.002) continue
      const c = centroid(cell)
      const distance = Math.hypot(c.x - entry.x, c.y - entry.y)
      result.push({
        polygon: size < 0 ? cell.reverse() : cell,
        centroid: c,
        dir: { x: (c.x - entry.x) / distance, y: (c.y - entry.y) / distance },
        distance,
      })
    }
  }
  return result
}
