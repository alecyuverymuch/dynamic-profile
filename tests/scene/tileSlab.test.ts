import { describe, expect, it } from 'vitest'
import { heroPixels, pixelsPerUnit, toPixels } from '../../src/scene/layout'
import { glassTilePlaces, SLAB, slabGeometry, TILE_OUTLINE } from '../../src/scene/tileSlab'

describe('glass tile placement', () => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 412, height: 839 },
  ]) {
    it(`puts each tile where heroPixels puts its HTML button, ${viewport.width}x${viewport.height}`, () => {
      const at = heroPixels(viewport)
      const k = pixelsPerUnit(viewport)
      const places = glassTilePlaces(viewport)
      expect(places.map(p => p.kind)).toEqual([...Array(5).fill('institution'), ...Array(3).fill('social')])
      places.forEach(place => {
        const [x, y] = toPixels(viewport, place.centre)
        const want = place.kind === 'institution' ? at.tiles[place.index] : at.socials[place.index]
        const size = place.kind === 'institution' ? at.tileSize : at.socialSize
        expect(x).toBeCloseTo(want.x, 6)
        expect(y).toBeCloseTo(want.y, 6)
        expect(2 * place.half * k).toBeCloseTo(size, 6)
      })
    })
  }
})

describe('slab geometry', () => {
  it('has its full outline at z=0, the rest behind, and the front face a bevel ahead', () => {
    const geometry = slabGeometry(TILE_OUTLINE)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.min.x).toBeCloseTo(-1, 6)
    expect(box.max.x).toBeCloseTo(1, 6)
    expect(box.min.y).toBeCloseTo(-1, 6)
    expect(box.max.y).toBeCloseTo(1, 6)
    expect(box.max.z).toBeCloseTo(SLAB.bevel, 6)
    expect(box.min.z).toBeCloseTo(-SLAB.depth - SLAB.bevel, 6)
    // the widest points lie at z = 0
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++)
      if (Math.abs(position.getX(i)) > 1 - 1e-6) expect([0, -SLAB.depth].some(z => Math.abs(position.getZ(i) - z) < 1e-6)).toBe(true)
    expect(geometry.groups.map(g => g.materialIndex).sort()).toContain(1)
  })
})
