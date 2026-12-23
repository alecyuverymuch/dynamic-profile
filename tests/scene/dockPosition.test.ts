import { describe, expect, it } from 'vitest'
import { dockPosition } from '../../src/scene/layout'
import { dockProgress, dockRange, HERO_EXIT } from '../../src/scene/explodeShown'

const cases = [
  { ring: { x: 1060, y: 36 }, anchor: { x: 284, y: 340 } },
  { ring: { x: 300, y: 500 }, anchor: { x: 20, y: -900 } },
  { ring: { x: 10, y: 10 }, anchor: { x: 900, y: 2400 } },
  { ring: { x: 50, y: 60 }, anchor: { x: 50, y: 60 } },
]

describe('dockPosition', () => {
  it('is the ring slot at t=0 and the anchor at t=1', () => {
    for (const { ring, anchor } of cases) {
      expect(dockPosition(ring, anchor, 0)).toEqual(ring)
      expect(dockPosition(ring, anchor, 1)).toEqual(anchor)
    }
  })

  it('never moves away from the anchor as t rises', () => {
    for (const { ring, anchor } of cases) {
      let last = Infinity
      for (let i = 0; i <= 10; i++) {
        const p = dockPosition(ring, anchor, i / 10)
        const d = Math.hypot(p.x - anchor.x, p.y - anchor.y)
        expect(d).toBeLessThanOrEqual(last + 1e-9)
        last = d
      }
    }
  })

  it('clamps t outside 0..1', () => {
    const { ring, anchor } = cases[0]
    expect(dockPosition(ring, anchor, -0.5)).toEqual(ring)
    expect(dockPosition(ring, anchor, 1.5)).toEqual(anchor)
  })
})

describe('dockProgress', () => {
  it('is 0 at rest and 1 once the glass is gone, for every tile', () => {
    for (let i = 0; i < 5; i++) {
      expect(dockProgress(i, 0)).toBe(0)
      expect(dockProgress(i, 1)).toBe(1)
    }
  })

  it('rises without going back, and keeps every tile on the ring while the summary line leaves', () => {
    for (let i = 0; i < 5; i++) {
      let last = 0
      for (let e = 0; e <= 1.0001; e += 0.01) {
        const t = dockProgress(i, e)
        expect(t).toBeGreaterThanOrEqual(last)
        expect(t).toBeLessThanOrEqual(1)
        if (e <= HERO_EXIT.stage[0]) expect(t).toBe(0)
        last = t
      }
    }
  })

  it('docks the first tile once its panel is fully shown, the others before it starts to show', () => {
    expect(dockProgress(0, HERO_EXIT.panels[1])).toBeLessThan(1)
    expect(dockProgress(0, 0.96)).toBe(1)
    for (let i = 1; i < 5; i++) expect(dockProgress(i, HERO_EXIT.panels[0] + 0.08)).toBe(1)
  })

  it('sends the four lower tiles off one at a time, CMU before UW-Madison', () => {
    const starts = [1, 2, 3, 4].map(i => dockRange(i)[0])
    expect(new Set(starts).size).toBe(4)
    // on a portrait ring UW's slot is above CMU's: CMU must be on its way first
    expect(dockRange(3)[0]).toBeLessThan(dockRange(4)[0])
    expect([...HERO_EXIT.dock.leaveOrder].sort()).toEqual([1, 2, 3, 4])
  })
})
