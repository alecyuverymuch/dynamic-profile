import { describe, expect, it } from 'vitest'
import {
  BUMP_COUNT,
  WELL_COUNT,
  blendTerrain,
  descentFade,
  gradient,
  height,
  pickStart,
  pickTerrain,
  sideMargin,
  stepPoint,
  type Terrain,
} from '../../src/scene/descent'
import { seededRandom } from '../../src/scene/random'

const desktop = { width: 1440, height: 900 }
const phone = { width: 390, height: 844 }
const seeds = Array.from({ length: 20 }, (_, i) => i + 1)

describe('descentFade', () => {
  it('runs from 0 at 0.85 to 1 at 1', () => {
    expect(descentFade(0)).toBe(0)
    expect(descentFade(0.85)).toBe(0)
    expect(descentFade(1)).toBe(1)
    expect(descentFade(0.9)).toBeLessThan(descentFade(0.95))
  })
})

describe('sideMargin', () => {
  it('is the width left beside the section column', () => {
    expect(sideMargin(1440)).toBe(240)
    expect(sideMargin(390)).toBe(12)
  })
})

describe('pickTerrain', () => {
  it('has six wells and two bumps', () => {
    const { wells } = pickTerrain(seededRandom(7), desktop)
    expect(wells.filter((w) => w.depth > 0)).toHaveLength(WELL_COUNT)
    expect(wells.filter((w) => w.depth < 0)).toHaveLength(BUMP_COUNT)
  })

  it('keeps wells and starts to the margins on wide screens', () => {
    const margin = sideMargin(desktop.width)
    const inMargin = (x: number) => x * desktop.width < margin || x * desktop.width > desktop.width - margin
    for (const seed of seeds) {
      const rand = seededRandom(seed)
      const terrain = pickTerrain(rand, desktop)
      for (const well of terrain.wells.filter((w) => w.depth > 0)) expect(inMargin(well.x)).toBe(true)
      for (let i = 0; i < 10; i++) expect(inMargin(pickStart(rand, desktop, terrain).x)).toBe(true)
    }
  })

  it('uses the whole width on phones', () => {
    const central = seeds.some((seed) =>
      pickTerrain(seededRandom(seed), phone).wells.some((w) => w.depth > 0 && w.x > 0.3 && w.x < 0.7),
    )
    expect(central).toBe(true)
  })

  it('gives phones broader, shallower wells, so fewer rings fall between the panels', () => {
    for (const seed of seeds) {
      for (const w of pickTerrain(seededRandom(seed), phone).wells.filter((w) => w.depth > 0)) {
        expect(w.depth).toBeLessThanOrEqual(0.6)
        expect(w.radius).toBeGreaterThanOrEqual(0.25)
      }
      for (const w of pickTerrain(seededRandom(seed), desktop).wells.filter((w) => w.depth > 0)) {
        expect(w.depth).toBeGreaterThanOrEqual(0.6)
        expect(w.radius).toBeLessThanOrEqual(0.28)
      }
    }
  })
})

describe('gradient', () => {
  it('matches a finite difference of height', () => {
    const rand = seededRandom(11)
    const terrain = pickTerrain(rand, desktop)
    const aspect = desktop.width / desktop.height
    const h = 1e-5
    for (let i = 0; i < 5; i++) {
      const x = rand()
      const y = rand()
      const [gx, gy] = gradient(terrain, x, y, aspect)
      const fx = (height(terrain, x + h, y, aspect) - height(terrain, x - h, y, aspect)) / (2 * h)
      const fy = (height(terrain, x, y + h, aspect) - height(terrain, x, y - h, aspect)) / (2 * h)
      expect(Math.abs(gx - fx)).toBeLessThan(1e-4)
      expect(Math.abs(gy - fy)).toBeLessThan(1e-4)
    }
  })
})

describe('blendTerrain', () => {
  it('returns each end exactly', () => {
    const a = pickTerrain(seededRandom(1), desktop)
    const b = pickTerrain(seededRandom(2), desktop)
    expect(blendTerrain(a, b, 0)).toEqual(a)
    expect(blendTerrain(a, b, 1)).toEqual(b)
  })
})

describe('stepPoint', () => {
  it.each([desktop, phone])('always ends at a low spot at $width x $height', (viewport) => {
    const aspect = viewport.width / viewport.height
    for (const seed of seeds) {
      const rand = seededRandom(seed)
      const terrain = pickTerrain(rand, viewport)
      const start = pickStart(rand, viewport, terrain)
      let p = start
      for (let i = 0; i < 60 * 30; i++) p = stepPoint(p, terrain, aspect, 1 / 30)
      expect(Math.hypot(...gradient(terrain, p.x, p.y, aspect))).toBeLessThan(1e-3)
      expect(height(terrain, p.x, p.y, aspect)).toBeLessThan(height(terrain, start.x, start.y, aspect))
    }
  })

  it('moves slowly', () => {
    const terrain: Terrain = { wells: [{ x: 0.5, y: 0.5, depth: 1, radius: 0.2 }] }
    const { moved } = stepPoint({ x: 0.5, y: 0.7 }, terrain, 1.6, 1)
    expect(moved).toBeGreaterThan(0.01)
    expect(moved).toBeLessThan(0.1)
  })

  it('reports settled on a well centre', () => {
    const terrain: Terrain = { wells: [{ x: 0.5, y: 0.5, depth: 1, radius: 0.2 }] }
    const next = stepPoint({ x: 0.5, y: 0.5 }, terrain, 1.6, 1 / 30)
    expect(next.moved).toBeLessThan(1e-6)
    expect(next.x).toBe(0.5)
    expect(next.y).toBe(0.5)
  })
})
