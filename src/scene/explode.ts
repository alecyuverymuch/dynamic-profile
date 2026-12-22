/**
 * The fly-apart: where one shard is at a given progress of the hero's scroll range.
 * Pure and deterministic. Positions are in the pane's own space: the impact point is the
 * origin, +z is toward the camera, which sits at z=120.
 *
 * Each shard has its own flight, started a little later the further it lies from the
 * impact. A flight lifts the piece a few units off the backing, then carries it toward
 * and past the camera, gathering speed, while it drifts outward and tumbles. Every piece
 * is behind the camera before `FLIGHT.fadeFrom`, so the fade that follows is never seen.
 */
export const FLIGHT = {
  /** Scroll progress one flight takes. */
  span: 0.66,
  /** Latest start of a flight, at the pane's rim. */
  rimDelay: 0.14,
  /** Extra start delay, at random per shard. */
  delayJitter: 0.05,
  /** Distance from the impact at which the start delay stops growing. */
  rim: 100,
  /** Share of a flight spent lifting off the backing. */
  liftShare: 0.2,
  /** Height of that lift. */
  lift: [1.5, 4.5],
  /** Total travel toward the camera. The camera is 120 away: every piece ends behind it. */
  travel: [140, 180],
  /** Exponent of the travel: above 1, the piece gathers speed. */
  travelPower: 2.4,
  /** Outward spread as a multiple of the rest distance from the impact. */
  spread: [1.3, 2.1],
  spreadPower: 2.2,
  /** Outward push independent of the rest distance, so pieces at the impact leave too. */
  push: [56, 76],
  pushPower: 4,
  /** The push direction may differ from the radial one by up to this, in radians. */
  pushTurn: 0.3,
  /** Tumble about the two in-plane axes, in radians, either way. */
  tumble: [0.9, 2.6],
  /** Turn about the pane's normal, in radians, either way. */
  twist: 1.1,
  tumblePower: 1.5,
  /** Progress from which opacity falls, reaching 0 at 1. */
  fadeFrom: 0.85,
} as const

type Vec3 = [number, number, number]

export type ShardPose = { position: Vec3; rotation: Vec3; opacity: number }

/** One shard's flight: fixed for a given rest position and seed. */
export type ShardFlight = {
  delay: number
  lift: number
  travel: number
  spread: number
  /** Push, as a vector in the pane's plane. */
  push: [number, number]
  /** Total turn about x, y and z. */
  turn: Vec3
}

/** The `k`-th number in 0..1 belonging to `seed`. */
function hash(seed: number, k: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad)
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

const between = ([lo, hi]: readonly [number, number], x: number) => lo + (hi - lo) * x
const signed = (x: number) => (x < 0.5 ? -1 : 1)
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/** Works out a shard's flight once; `flightAt` then costs no allocation. */
export function shardFlight(rest: { position: Vec3 }, seed: number): ShardFlight {
  const [x, y] = rest.position
  const distance = Math.hypot(x, y)
  // a piece lying on the impact has no outward direction of its own
  const radial = distance > 1e-3 ? Math.atan2(y, x) : hash(seed, 0) * Math.PI * 2
  const heading = radial + (hash(seed, 1) - 0.5) * 2 * FLIGHT.pushTurn
  const push = between(FLIGHT.push, hash(seed, 2))
  return {
    delay: FLIGHT.rimDelay * Math.min(1, distance / FLIGHT.rim) + FLIGHT.delayJitter * hash(seed, 3),
    lift: between(FLIGHT.lift, hash(seed, 4)),
    travel: between(FLIGHT.travel, hash(seed, 5)),
    spread: between(FLIGHT.spread, hash(seed, 6)),
    push: [Math.cos(heading) * push, Math.sin(heading) * push],
    turn: [
      signed(hash(seed, 7)) * between(FLIGHT.tumble, hash(seed, 8)),
      signed(hash(seed, 9)) * between(FLIGHT.tumble, hash(seed, 10)),
      (hash(seed, 11) * 2 - 1) * FLIGHT.twist,
    ],
  }
}

/** Writes the pose at `progress` (0..1) into `out` and returns it. Allocates nothing. */
export function flightAt(
  flight: ShardFlight,
  rest: { position: Vec3; rotation: Vec3 },
  progress: number,
  out: ShardPose,
): ShardPose {
  const p = progress <= 0 ? 0 : progress >= 1 ? 1 : progress
  const t = Math.min(1, Math.max(0, (p - flight.delay) / FLIGHT.span))
  const spread = flight.spread * Math.pow(t, FLIGHT.spreadPower)
  const push = Math.pow(t, FLIGHT.pushPower)
  const turn = Math.pow(t, FLIGHT.tumblePower)
  out.position[0] = rest.position[0] + rest.position[0] * spread + flight.push[0] * push
  out.position[1] = rest.position[1] + rest.position[1] * spread + flight.push[1] * push
  out.position[2] =
    rest.position[2] +
    flight.lift * smooth(t / FLIGHT.liftShare) +
    (flight.travel - flight.lift) * Math.pow(t, FLIGHT.travelPower)
  out.rotation[0] = rest.rotation[0] + flight.turn[0] * turn
  out.rotation[1] = rest.rotation[1] + flight.turn[1] * turn
  out.rotation[2] = rest.rotation[2] + flight.turn[2] * turn
  out.opacity = 1 - smooth((p - FLIGHT.fadeFrom) / (1 - FLIGHT.fadeFrom))
  return out
}

/**
 * A shard's position, rotation and opacity at `progress` of the explosion. At 0 it is
 * `rest` with opacity 1; at 1 it is far out along its radial direction, behind the
 * camera, with opacity 0. `seed` picks the shard's own flight: <Shards> passes its index.
 */
export function shardTransform(
  rest: { position: Vec3; rotation: Vec3 },
  progress: number,
  seed: number,
): ShardPose {
  return flightAt(shardFlight(rest, seed), rest, progress, { position: [0, 0, 0], rotation: [0, 0, 0], opacity: 1 })
}
