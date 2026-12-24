import * as THREE from 'three'
import { CRACK, CRACK_TIMING, fracture, type Piece, type V } from './tileFracture'

/**
 * How a cracked tile moves, from Alec's prototype (spike/tile-crack.ts). Lengths in the
 * tile's half-widths, angles in radians, all times `CRACK.spread` where they move pieces.
 *
 * - `release`: a piece lets go once the crack front has passed its centre by this much.
 * - `out`: each piece moves out along its way by out[0] + out[1] * push; `lift` raises
 *   it by lift * lift-share; `turn` tips it about the line across its way out.
 * - Hold: the tile tilts `tilt` per half-width of pointer offset, closing `tiltLerp` of
 *   the gap per 60 fps frame; pieces within `pressRadius` of the pointer press in by
 *   `pressDepth` s^2 and tip away from it by `pressTip` s^2, s = 1 - d / pressRadius.
 * - Mend: the frost front starts `frostLead` s before the pieces have settled and runs
 *   from the outline to `frontEnd` (past the centre, with the front's soft band).
 */
export const CRACK_MOTION = {
  release: 0.3,
  out: [0.018, 0.026] as const,
  lift: 0.035,
  turn: 0.07,
  tilt: 0.22,
  tiltLerp: 0.12,
  pressRadius: 0.75,
  pressDepth: 0.05,
  pressTip: 0.09,
  frostLead: 0.15,
  frontEnd: 1.2,
}

export const power2Out = (x: number) => 1 - (1 - x) * (1 - x)
export const power3InOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const sineInOut = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2
const unit = (x: number) => Math.min(1, Math.max(0, x))

/** One piece of a cracked tile, with its own share of the motion. */
export type CrackPiece = Piece & { push: number; lift: number; turn: number }

/** The pieces of a strike, each with its random push, lift and turn; `reach` is how far the front runs. */
export function crackPieces(entry: V, dir: V, random: () => number): { pieces: CrackPiece[]; reach: number } {
  const pieces = fracture(entry, dir, { pieces: CRACK.pieces, random }).map(piece => ({
    ...piece,
    lift: random(),
    push: 0.4 + random() * 0.6,
    turn: (random() - 0.5) * 2,
  }))
  const far = pieces.reduce((m, p) => Math.max(m, p.distance), 0)
  return { pieces, reach: far + CRACK_MOTION.release }
}

export type CrackPhase = 'cracking' | 'held' | 'mending' | 'done'

/** A crack's timeline: what the frame loop steps, and what the materials and pieces read. */
export interface CrackClock {
  phase: CrackPhase
  /** Seconds since the strike (cracking, held) or since the leave (mending). */
  clock: number
  /** How far the crack has run, 0..1 (eased). */
  t: number
  /** How far the pieces stand apart, 0..1: 1 cracked, 0 settled. */
  open: number
  /** `open` when the mend began. */
  openFrom: number
  /** The edges' flash (emissive). */
  flash: number
  /** The returning frost, in half-widths in from the outline; -1 before it starts. */
  front: number
}

export function newClock(): CrackClock {
  return { phase: 'done', clock: 0, t: 0, open: 0, openFrom: 0, flash: 0, front: -1 }
}

/** A fresh strike. Under reduced motion the crack is there at once, still, with no flash. */
export function strike(c: CrackClock, reduced: boolean) {
  c.clock = 0
  c.front = -1
  c.openFrom = 1
  if (reduced) {
    // as if the run and the flash were over
    Object.assign(c, { phase: 'held', t: 1, open: 1, flash: CRACK_TIMING.edgeFlash[1] })
    c.clock = Math.max(CRACK_TIMING.runS, CRACK_TIMING.flashS)
    return
  }
  Object.assign(c, { phase: 'cracking', t: 0, open: 1, flash: CRACK_TIMING.edgeFlash[0] })
}

/** The pointer left: the pieces settle and the frost returns. Under reduced motion it is gone at once. */
export function mend(c: CrackClock, reduced: boolean) {
  if (c.phase === 'done' || c.phase === 'mending') return
  c.phase = reduced ? 'done' : 'mending'
  c.clock = 0
  c.openFrom = c.open
}

/** The time a mend takes, from the leave to the whole slab. */
export const MEND_S = CRACK_TIMING.settleS - CRACK_MOTION.frostLead + CRACK_TIMING.mendFrostS

/** Moves the timeline on by `dt` seconds. */
export function step(c: CrackClock, dt: number) {
  if (c.phase === 'done') return
  c.clock += dt
  const { runS, flashS, settleS, mendFrostS, edgeFlash } = CRACK_TIMING
  if (c.phase === 'cracking' || c.phase === 'held') {
    c.t = power2Out(unit(c.clock / runS))
    c.flash = edgeFlash[0] + (edgeFlash[1] - edgeFlash[0]) * power2Out(unit(c.clock / flashS))
    c.open = 1
    if (c.phase === 'cracking' && c.clock >= runS) c.phase = 'held'
    return
  }
  c.open = c.openFrom * (1 - power3InOut(unit(c.clock / settleS)))
  const frost = (c.clock - (settleS - CRACK_MOTION.frostLead)) / mendFrostS
  c.front = frost <= 0 ? -1 : sineInOut(unit(frost)) * CRACK_MOTION.frontEnd
  if (c.clock >= MEND_S) {
    c.phase = 'done'
    c.open = 0
  }
}

/** Nothing about the crack is changing: fully cracked, the flash spent (the pointer's part is the caller's). */
export function settled(c: CrackClock): boolean {
  return c.phase === 'done' || (c.phase === 'held' && c.clock >= Math.max(CRACK_TIMING.runS, CRACK_TIMING.flashS))
}

const axis = new THREE.Vector3()
const tip = new THREE.Quaternion()
const press = new THREE.Quaternion()
const centre = new THREE.Vector3()

/**
 * A piece's transform within the tile (tile space, half-width 1): moved out from the
 * strike and tipped as the crack has run (`t`, of `reach`) and as far as it stands open,
 * and pressed in by the pointer (`pointer`, tile space, or null). Its geometry is in tile
 * space, so the turn is about its own centre. Writes `out`; allocates nothing.
 */
export function piecePose(
  piece: CrackPiece,
  c: Pick<CrackClock, 't' | 'open'>,
  reach: number,
  pointer: V | null,
  out: THREE.Matrix4,
): THREE.Matrix4 {
  const s = CRACK.spread
  const m = CRACK_MOTION
  const a = unit((c.t * reach - piece.distance) / m.release) * c.open
  let pressed = 0
  let px = 0
  let py = 0
  if (pointer) {
    const dx = piece.centroid.x - pointer.x
    const dy = piece.centroid.y - pointer.y
    const d = Math.hypot(dx, dy)
    const k = Math.max(0, 1 - d / m.pressRadius)
    pressed = k * k * c.open
    px = dx / (d || 1)
    py = dy / (d || 1)
  }
  const away = (m.out[0] + m.out[1] * piece.push) * a * s
  // tip about the line across the piece's way out
  tip.setFromAxisAngle(axis.set(-piece.dir.y, piece.dir.x, 0), m.turn * piece.turn * a * s)
  // and, under the pointer, its near side pressed down: about the line across the way from the pointer
  press.setFromAxisAngle(axis.set(-py, px, 0), -m.pressTip * pressed * s)
  tip.premultiply(press)
  out.makeRotationFromQuaternion(tip)
  centre.set(piece.centroid.x, piece.centroid.y, 0).applyMatrix4(out)
  out.setPosition(
    piece.centroid.x + piece.dir.x * away - centre.x,
    piece.centroid.y + piece.dir.y * away - centre.y,
    (m.lift * piece.lift * a - m.pressDepth * pressed) * s - centre.z,
  )
  return out
}
