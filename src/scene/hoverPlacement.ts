import { seededRandom } from './random'

/** Values of the hover border, used by <HoverShards>. Lengths are shares of the tile's edge. */
export const HOVER = {
  /** Pieces in the border. */
  count: 14,
  /** Half-extent of the rounded square the pieces lie along. */
  radius: 0.64,
  /** Length of a piece of relative scale 1, along its long axis. */
  length: 0.4,
  /** Thickness of every piece. Thicker than the pane's shards beside a tile: the fracture edge is what is seen. */
  thickness: 0.26,
  /** Whole formation and whole dissolve, start of the first piece to end of the last. */
  formMs: 320,
  dissolveMs: 220,
  /** Share of the formation spent starting pieces one after another round the border. */
  stagger: 0.45,
  /** A forming piece starts this far outside its place. */
  flyIn: 0.5,
  /** Border displacement per unit of pointer displacement from the tile's centre. */
  follow: 0.3,
  /** The pointer displacement that counts is capped at this (brief: at most 0.6). */
  maxDisplacement: 0.6,
  /** Spring that carries the border after the pointer: slightly underdamped, settles in about 250 ms. */
  spring: { stiffness: 220, damping: 24 },
  /**
   * A small lamp over the tile (see hoverLamp.ts), lit only while the border is up: without a light of their
   * own, clear splinters over a dark pane are all but invisible. What it shows is the
   * glass's own surfaces, mostly the fracture edges; nothing is drawn around them. It
   * hangs `height` over the border and moves with it (`travel` times as far), so the
   * border keeps its look as it shifts, and it reaches no further than `reach`, which
   * keeps it off the pane behind. The low tier's
   * glass has no effect chain and a curve that holds faint reflections down, so it needs
   * `low` times the light for the same reading.
   */
  light: { color: '#dff3ee', intensity: 45000, low: 10, height: 1.3, travel: 1, reach: 2.3 },
}

export interface HoverPiece {
  /** Centre of the piece; z is a small offset from the border's own plane. */
  position: [number, number, number]
  /** Euler XYZ, radians. z lays the piece's long axis along the border. */
  rotation: [number, number, number]
  /** Relative length of the piece, about 1. */
  scale: number
}

/** Corner radius of the border's path, as a share of `radius`. */
const CORNER = 0.45
/** How far a piece may sit inside or outside the path, as a share of `radius`. */
const WANDER = 0.045
/** How far a piece may slide along the path, as a share of its slot. */
const SLIDE = 0.3
/**
 * Every piece is rolled about its long axis so that its inner side rises towards the
 * viewer, like the bevel of a frame: the fracture edge along that side then faces both
 * the viewer and a light held over the centre, and each face looks out at a different
 * part of the room.
 */
const BEVEL = 0.36
/** Each piece's own variation of that roll, and its pitch along the border, radians either way. */
const TILT = 0.2
/** Each piece's own turn away from the path's direction, radians either way. */
const SKEW = 0.15
/**
 * Pieces on the side the pointer moves towards travel further than those behind it:
 * 1 + LEAD on the near side, 1 - LEAD on the far side, 1 on average.
 */
const LEAD = 0.8
/** Radians a piece leans towards the pointer per `radius` of offset. */
const LEAN = 0.4

type Matrix = [number, number, number, number, number, number, number, number, number]

/** Row-major 3x3 rotations about one axis. */
const turn = {
  x: (a: number): Matrix => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)],
  y: (a: number): Matrix => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)],
  z: (a: number): Matrix => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1],
}

function multiply(a: Matrix, b: Matrix): Matrix {
  const out = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Matrix
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
  return out
}

/** The Euler XYZ angles (as three.js reads them) of a rotation matrix. */
function eulerXYZ(m: Matrix): [number, number, number] {
  const y = Math.asin(Math.min(1, Math.max(-1, m[2])))
  return Math.abs(m[2]) < 0.9999999
    ? [Math.atan2(-m[5], m[8]), y, Math.atan2(-m[1], m[0])]
    : [Math.atan2(m[7], m[4]), y, 0]
}

/** A point on a rounded square of half-extent `r`, `s` in 0..1 along it, with its outward normal. */
function onPath(r: number, s: number): { x: number; y: number; nx: number; ny: number } {
  const corner = r * CORNER
  const side = 2 * (r - corner)
  const arc = (Math.PI / 2) * corner
  // start at the middle of the top side, run clockwise as seen on screen (y up)
  let d = (((s % 1) + 1) % 1) * 4 * (side + arc) + side / 2
  for (let q = 0; ; q = (q + 1) % 4) {
    // side q runs along direction (cos, sin) of -q * 90 degrees, its normal 90 degrees ahead
    const a = (-q * Math.PI) / 2
    const tx = Math.cos(a)
    const ty = Math.sin(a)
    const nx = -ty
    const ny = tx
    if (d < side) {
      const along = d - side / 2
      return { x: nx * r + tx * along, y: ny * r + ty * along, nx, ny }
    }
    d -= side
    if (d < arc) {
      const turn = d / corner
      const cx = nx * (r - corner) + tx * (r - corner)
      const cy = ny * (r - corner) + ty * (r - corner)
      const ox = nx * Math.cos(turn) + tx * Math.sin(turn)
      const oy = ny * Math.cos(turn) + ty * Math.sin(turn)
      return { x: cx + ox * corner, y: cy + oy * corner, nx: ox, ny: oy }
    }
    d -= arc
  }
}

/**
 * Where the pieces of a hover border go: `count` pieces spread along a rounded square of
 * half-extent `radius` about `center`, each laid along the border with its own small
 * wander, turn and tilt. The whole border is displaced by `pointerOffset` (on average
 * exactly; the side nearer the pointer a little more, the far side less) and every piece
 * leans towards it. The same arguments always give the same result.
 */
export function hoverPlacement(
  count: number,
  center: [number, number],
  radius: number,
  pointerOffset: [number, number],
  seed: number,
): HoverPiece[] {
  const random = seededRandom(Math.abs(Math.round(seed)) * 7919 + 13)
  const spread = () => random() * 2 - 1
  const [ox, oy] = pointerOffset
  const reach = Math.hypot(ox, oy)
  const start = random()
  const pieces: HoverPiece[] = []
  let drift = 0
  for (let i = 0; i < count; i++) {
    const at = onPath(radius, start + (i + spread() * SLIDE) / count)
    const out = radius * WANDER * spread()
    const facing = reach > 0 ? (at.nx * ox + at.ny * oy) / reach : 0
    const travel = 1 + LEAD * facing
    drift += travel
    pieces.push({
      position: [
        center[0] + at.x + at.nx * out + ox * travel,
        center[1] + at.y + at.ny * out + oy * travel,
        radius * 0.06 * spread(),
      ],
      rotation: eulerXYZ(
        [
          // last, in the border's own frame: the lean towards the pointer
          turn.x((-oy / radius) * LEAN),
          turn.y((ox / radius) * LEAN),
          // along the path: a quarter turn back from the outward normal
          turn.z(Math.atan2(at.ny, at.nx) - Math.PI / 2),
          // about the path: the bevel, then the piece's own pitch and skew
          turn.x(-BEVEL + TILT * spread()),
          turn.y(TILT * spread()),
          turn.z(SKEW * spread()),
        ].reduce(multiply),
      ),
      scale: 0.82 + 0.4 * random(),
    })
  }
  // the pieces are not spread perfectly evenly, so take out what is left of the lead:
  // the border as a whole moves by exactly the offset
  const excess = count > 0 ? drift / count - 1 : 0
  for (const piece of pieces) {
    piece.position[0] -= ox * excess
    piece.position[1] -= oy * excess
  }
  return pieces
}
