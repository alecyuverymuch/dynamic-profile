import { expect, it } from 'vitest'
import { flightAt, shardFlight, shardTransform, type ShardPose } from '../../src/scene/explode'

const rest = { position: [10, -4, 1] as [number, number, number], rotation: [0.05, -0.03, 0.02] as [number, number, number] }
const r = (p: number[]) => Math.hypot(p[0], p[1])

it('progress 0 is rest', () => expect(shardTransform(rest, 0, 7)).toEqual({ ...rest, opacity: 1 }))

it('progress 1 is far, toward camera, invisible', () => {
  const t = shardTransform(rest, 1, 7)
  expect(r(t.position)).toBeGreaterThan(5 * r(rest.position))
  expect(t.position[2]).toBeGreaterThan(rest.position[2] + 80)
  expect(t.opacity).toBe(0)
})

it('distance is monotonic and opacity non-increasing', () => {
  let d = -1
  let o = 2
  for (let i = 0; i <= 10; i++) {
    const t = shardTransform(rest, i / 10, 7)
    expect(r(t.position)).toBeGreaterThanOrEqual(d)
    expect(t.opacity).toBeLessThanOrEqual(o)
    d = r(t.position)
    o = t.opacity
  }
})

it('deterministic per seed, different across seeds', () => {
  expect(shardTransform(rest, 0.5, 7)).toEqual(shardTransform(rest, 0.5, 7))
  expect(shardTransform(rest, 0.5, 7)).not.toEqual(shardTransform(rest, 0.5, 8))
})

it('origin shard still gets a direction', () =>
  expect(r(shardTransform({ position: [0, 0, 0], rotation: [0, 0, 0] }, 1, 3).position)).toBeGreaterThan(50))

it('holds for every seed and a spread of rest positions, in fine steps', () => {
  for (let seed = 0; seed < 247; seed++) {
    const a = seed * 2.399963
    const radius = (seed % 19) * 5.5
    const at = { position: [Math.cos(a) * radius, Math.sin(a) * radius, (seed % 4) - 1] as [number, number, number], rotation: rest.rotation }
    let d = -1
    let z = -Infinity
    let o = 2
    for (let i = 0; i <= 200; i++) {
      const t = shardTransform(at, i / 200, seed)
      expect(r(t.position)).toBeGreaterThanOrEqual(d)
      expect(t.position[2]).toBeGreaterThanOrEqual(z)
      expect(t.opacity).toBeLessThanOrEqual(o)
      d = r(t.position)
      z = t.position[2]
      o = t.opacity
    }
    expect(z).toBeGreaterThan(at.position[2] + 80)
    expect(o).toBe(0)
  }
})

it('every shard is behind the camera before it starts to shrink', () => {
  for (let seed = 0; seed < 247; seed++) {
    const a = seed * 2.399963
    const at = { position: [Math.cos(a) * seed * 0.4, Math.sin(a) * seed * 0.4, 0] as [number, number, number], rotation: rest.rotation }
    const t = shardTransform(at, 0.85, seed)
    expect(t.opacity).toBe(1)
    // the camera is at z=120; nothing behind it is drawn
    expect(t.position[2]).toBeGreaterThan(130)
  }
})

it('flightAt writes the same pose into a reused object', () => {
  const out: ShardPose = { position: [0, 0, 0], rotation: [0, 0, 0], opacity: 0 }
  const flight = shardFlight(rest, 7)
  for (const p of [0, 0.2, 0.55, 0.9, 1]) {
    expect(flightAt(flight, rest, p, out)).toBe(out)
    expect(out).toEqual(shardTransform(rest, p, 7))
  }
})

it('the hero leaves in order: tiles, then the name, before the first section shows at 0.7', async () => {
  const { fadeOut, HERO_EXIT } = await import('../../src/scene/explodeShown')
  expect(fadeOut(HERO_EXIT.stage, 0)).toBe(1)
  // the name starts to clear as the first shards lift, and is gone by 0.45
  expect(fadeOut(HERO_EXIT.name, 0)).toBe(1)
  expect(HERO_EXIT.name[0]).toBeLessThanOrEqual(0.05)
  expect(fadeOut(HERO_EXIT.name, 0.2)).toBeLessThan(1)
  expect(fadeOut(HERO_EXIT.name, 0.45)).toBe(0)
  expect(HERO_EXIT.stage[1]).toBeLessThanOrEqual(0.7)
  expect(fadeOut(HERO_EXIT.name, 0.7)).toBe(0)
  expect(fadeOut(HERO_EXIT.dust, 0.7)).toBe(0)
  // every shard has gone before the last of the fade, behind the camera
  for (let seed = 0; seed < 247; seed++) expect(shardTransform(rest, 1, seed).opacity).toBe(0)
})

it('the lamps are at full strength at rest and out once the glass has gone', async () => {
  const { lampLevel } = await import('../../src/scene/explodeShown')
  expect(lampLevel(0)).toBe(1)
  expect(lampLevel(0.3)).toBe(1)
  expect(lampLevel(1)).toBe(0)
  // and back on the way up
  expect(lampLevel(0.6)).toBeGreaterThan(0)
})
