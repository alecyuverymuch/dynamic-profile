import { describe, expect, it } from 'vitest'
import { HOVER, hoverPlacement } from '../../src/scene/hoverPlacement'

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

describe('hoverPlacement', () => {
  it('is deterministic for a seed', () =>
    expect(hoverPlacement(14, [0, 0], 5, [0, 0], 3)).toEqual(hoverPlacement(14, [0, 0], 5, [0, 0], 3)))

  it('differs between seeds', () =>
    expect(hoverPlacement(14, [0, 0], 5, [0, 0], 3)).not.toEqual(hoverPlacement(14, [0, 0], 5, [0, 0], 4)))

  it('surrounds the center', () => {
    const p = hoverPlacement(14, [10, 5], 5, [0, 0], 3)
    expect(p).toHaveLength(14)
    p.forEach(s => expect(Math.hypot(s.position[0] - 10, s.position[1] - 5)).toBeGreaterThan(3.5))
  })

  it('has pieces on every side of the center', () => {
    const p = hoverPlacement(14, [10, 5], 5, [0, 0], 3)
    const octants = new Set(p.map(s => Math.floor((Math.atan2(s.position[1] - 5, s.position[0] - 10) + Math.PI) / (Math.PI / 4)) % 8))
    expect(octants.size).toBe(8)
  })

  it('follows the pointer offset', () => {
    const a = hoverPlacement(14, [0, 0], 5, [0, 0], 3)
    const b = hoverPlacement(14, [0, 0], 5, [1.5, 0], 3)
    expect(mean(b.map(s => s.position[0])) - mean(a.map(s => s.position[0]))).toBeCloseTo(1.5, 0)
  })

  it('turns the pieces as the pointer offset changes', () => {
    const a = hoverPlacement(14, [0, 0], 5, [0, 0], 3)
    const b = hoverPlacement(14, [0, 0], 5, [1.5, 0], 3)
    expect(b.map(s => s.rotation)).not.toEqual(a.map(s => s.rotation))
  })

  it('keeps to the limits set for the border', () => {
    expect(HOVER.formMs).toBeLessThanOrEqual(400)
    expect(HOVER.dissolveMs).toBeLessThanOrEqual(400)
    expect(HOVER.maxDisplacement).toBeLessThanOrEqual(0.6)
    expect(HOVER.follow).toBeLessThanOrEqual(1)
    // at the furthest shift, the side that moves inwards still clears the tile's edge
    const tile = 7
    const reach = tile * HOVER.maxDisplacement * HOVER.follow
    for (const offset of [[reach, 0], [0, -reach], [reach * 0.7, reach * 0.7]] as [number, number][]) {
      for (const piece of hoverPlacement(HOVER.count, [0, 0], tile * HOVER.radius, offset, 2)) {
        const dx = Math.abs(piece.position[0])
        const dy = Math.abs(piece.position[1])
        expect(Math.max(dx, dy)).toBeGreaterThan(tile * 0.5)
      }
    }
  })
})
