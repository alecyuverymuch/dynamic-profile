import { describe, expect, it } from 'vitest'
import { renderGlobeFrame } from '../../src/sections/globe/renderGlobe'
import { isLand, LAND_COLS, LAND_ROWS, LAND_MASK } from '../../src/sections/globe/land'

const f = (a: number) => renderGlobeFrame(a, 40, 20)

describe('renderGlobeFrame', () => {
  it('has the requested shape', () => {
    const l = f(0).split('\n')
    expect(l).toHaveLength(20)
    l.forEach(x => expect(x).toHaveLength(40))
  })
  it('corners are empty', () => {
    const l = f(0).split('\n')
    expect(l[0][0]).toBe(' ')
    expect(l[19][39]).toBe(' ')
  })
  it('rotation changes the frame', () => expect(f(0)).not.toBe(f(Math.PI / 2)))
  it('is periodic and deterministic', () => {
    expect(f(1)).toBe(f(1 + 2 * Math.PI))
    expect(f(1)).toBe(f(1 - 2 * Math.PI))
    expect(f(1)).toBe(f(1))
  })
  it('is not blank', () => expect(f(0).replace(/\s/g, '').length).toBeGreaterThan(100))
  it('stays round in a box that is wider than the sphere', () => {
    const l = renderGlobeFrame(0, 80, 20).split('\n')
    l.forEach(x => expect(x.slice(0, 19).trim() + x.slice(-19).trim()).toBe(''))
  })
})

describe('land mask', () => {
  it('has the declared size', () => {
    expect(LAND_MASK).toHaveLength(LAND_ROWS)
    LAND_MASK.forEach(row => expect(row).toHaveLength(LAND_COLS))
  })
  it('knows continents from oceans', () => {
    for (const [lat, lon] of [[12, 18], [52, 22], [42, -102], [-12, -58], [-22, 132], [62, 92], [-82, 40]]) {
      expect(isLand(lat, lon), `${lat},${lon}`).toBe(true)
    }
    for (const [lat, lon] of [[2, -142], [-32, -18], [32, -42], [-32, 82], [22, 162]]) {
      expect(isLand(lat, lon), `${lat},${lon}`).toBe(false)
    }
  })
})
