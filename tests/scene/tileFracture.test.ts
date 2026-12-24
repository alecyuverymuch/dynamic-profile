import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../src/scene/random'
import { entryAlong, entryFrom, fracture, TILE_CORNER, tileOutline, topEntry, type Piece, type V } from '../../src/scene/tileFracture'

const area = (poly: V[]) =>
  poly.reduce((s, a, i) => {
    const b = poly[(i + 1) % poly.length]
    return s + (a.x * b.y - b.x * a.y) / 2
  }, 0)

const outline = tileOutline()
const exactArea = 4 - (4 - Math.PI) * TILE_CORNER ** 2

/** How far p lies outside the convex counter-clockwise outline (negative inside). */
const outside = (p: V) =>
  Math.max(
    ...outline.map((a, i) => {
      const b = outline[(i + 1) % outline.length]
      return ((b.y - a.y) * (p.x - a.x) - (b.x - a.x) * (p.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y)
    }),
  )

const strikes = [
  topEntry(),
  ...[-0.9, -0.4, 0, 0.3, 0.9].flatMap(s =>
    [
      { x: -0.98, y: s },
      { x: 0.98, y: s },
      { x: s, y: 0.98 },
      { x: s, y: -0.98 },
    ].map(entryFrom),
  ),
]
const seeds = Array.from({ length: 20 }, (_, i) => i + 1)

const strike = ({ entry, dir }: { entry: V; dir: V }, seed: number, pieces?: number) =>
  fracture(entry, dir, { pieces, random: seededRandom(seed) })

const all: Piece[] = strikes.flatMap(s => seeds.flatMap(seed => strike(s, seed)))

describe('tileOutline', () => {
  it('is convex and counter-clockwise', () => {
    for (let i = 0; i < outline.length; i++) {
      const [a, b, c] = [0, 1, 2].map(k => outline[(i + k) % outline.length])
      expect((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)).toBeGreaterThan(0)
    }
    expect(area(outline)).toBeGreaterThan(0)
  })

  it('has the area of the rounded square', () => {
    // straight segments cut inside the arcs: 6 per corner is about 1.4e-3 short
    expect(Math.abs(area(outline) - exactArea)).toBeLessThan(2e-3)
    expect(Math.abs(area(tileOutline(12)) - exactArea)).toBeLessThan(1e-3)
  })
})

describe('fracture', () => {
  it('covers the tile with counter-clockwise pieces inside the outline', () => {
    for (const s of strikes)
      for (const seed of seeds) {
        let sum = 0
        for (const p of strike(s, seed)) {
          expect(area(p.polygon)).toBeGreaterThan(0.002)
          for (const v of p.polygon) expect(outside(v)).toBeLessThan(1e-6)
          sum += area(p.polygon)
        }
        // never more than the tile, and short only by the slivers (area <= 0.002) that are dropped
        expect(sum - area(outline)).toBeLessThan(1e-4)
        expect(area(outline) - sum).toBeLessThan(4e-3)
      }
  })

  it('never lays one piece over another', () => {
    const inPolygon = (p: V, poly: V[]) =>
      poly.reduce((inside, a, i) => {
        const b = poly[(i + 1) % poly.length]
        const crosses = a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)
        return crosses ? !inside : inside
      }, false)
    // offset so that no sample lands on the outline or the strike point
    const samples = Array.from({ length: 40 * 40 }, (_, i) => ({
      x: -0.9871 + (i % 40) * 0.0503,
      y: -0.9913 + Math.floor(i / 40) * 0.0507,
    }))
    for (const s of strikes)
      for (const seed of seeds.slice(0, 5)) {
        const pieces = strike(s, seed)
        for (const q of samples) expect(pieces.filter(p => inPolygon(q, p.polygon)).length).toBeLessThan(2)
      }
  })

  it('gives each piece its way out from the strike', () => {
    const { entry, dir } = topEntry()
    for (const p of strike({ entry, dir }, 3)) {
      expect(Math.hypot(p.dir.x, p.dir.y)).toBeCloseTo(1)
      expect(entry.x + p.dir.x * p.distance).toBeCloseTo(p.centroid.x)
      expect(entry.y + p.dir.y * p.distance).toBeCloseTo(p.centroid.y)
    }
  })

  it('breaks smaller near the strike', () => {
    const mean = (ps: Piece[]) => ps.reduce((s, p) => s + area(p.polygon), 0) / ps.length
    expect(mean(all.filter(p => p.distance < 0.5))).toBeLessThan(mean(all.filter(p => p.distance > 1.2)))
  })

  it('repeats for a seed and differs across seeds', () => {
    expect(strike(strikes[1], 7)).toEqual(strike(strikes[1], 7))
    expect(strike(strikes[1], 7)).not.toEqual(strike(strikes[1], 8))
  })

  it('makes more pieces at a higher density', () => {
    const count = (pieces: number) => strikes.reduce((n, s) => n + seeds.reduce((m, seed) => m + strike(s, seed, pieces).length, 0), 0)
    expect(count(2)).toBeGreaterThan(count(1))
  })
})

describe('entryFrom', () => {
  it('returns the nearest side and its inward normal', () => {
    expect(entryFrom({ x: -0.95, y: 0.2 })).toEqual({ entry: { x: -1, y: 0.2 }, dir: { x: 1, y: 0 } })
    expect(entryFrom({ x: 0.95, y: -0.2 })).toEqual({ entry: { x: 1, y: -0.2 }, dir: { x: -1, y: 0 } })
    expect(entryFrom({ x: 0.2, y: 0.95 })).toEqual({ entry: { x: 0.2, y: 1 }, dir: { x: 0, y: -1 } })
    expect(entryFrom({ x: -0.2, y: -0.95 })).toEqual({ entry: { x: -0.2, y: -1 }, dir: { x: 0, y: 1 } })
  })

  it('clamps the position along the edge', () => {
    expect(entryFrom({ x: 0.99, y: 0.9 }).entry).toEqual({ x: 1, y: 0.75 })
    expect(entryFrom({ x: -0.9, y: -0.99 }).entry).toEqual({ x: -0.75, y: -1 })
  })

  it('has a top strike for keyboard focus', () => {
    expect(topEntry()).toEqual({ entry: { x: 0, y: 1 }, dir: { x: 0, y: -1 } })
  })
})

describe('entryAlong', () => {
  it('strikes from the edge the step crossed, not the edge nearest where the pointer landed', () => {
    // in from the left, landing in the upper third: the nearest edge would be the top
    const { entry, dir } = entryAlong({ x: -1.3, y: 0.55 }, { x: -0.3, y: 0.8 })
    expect(entry.x).toBe(-1)
    expect(dir).toEqual({ x: 1, y: 0 })
  })
  it('strikes from the top for a step down through the top edge near a side', () => {
    const { entry, dir } = entryAlong({ x: 0.7, y: 1.4 }, { x: 0.9, y: 0.4 })
    expect(entry.y).toBe(1)
    expect(dir).toEqual({ x: 0, y: -1 })
  })
  it('falls back to the nearest edge when the step started inside or missed the tile', () => {
    expect(entryAlong({ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.2 })).toEqual(entryFrom({ x: 0.9, y: 0.2 }))
    expect(entryAlong({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })).toEqual(entryFrom({ x: 0.5, y: 0.5 }))
    expect(entryAlong({ x: -3, y: 3 }, { x: 0.2, y: 0.9 })).toEqual(entryFrom(entryAlong({ x: -3, y: 3 }, { x: 0.2, y: 0.9 }).entry))
  })
})
