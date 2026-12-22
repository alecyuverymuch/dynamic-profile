import { describe, expect, it } from 'vitest'
import { CAMERA, worldSize } from '../../src/scene/layout'

describe('scene layout', () => {
  it('uses the prototype camera', () => {
    expect(CAMERA).toEqual({ fov: 35, z: 120 })
  })

  it('reports the world units visible at z=0', () => {
    const size = worldSize({ width: 1280, height: 720 })
    expect(Math.abs(size.height - 2 * Math.tan((17.5 * Math.PI) / 180) * 120)).toBeLessThan(0.1)
    expect(size.height).toBeCloseTo(75.67, 1)
    expect(size.width / size.height).toBeCloseTo(1280 / 720, 6)
  })

  it('keeps the visible height fixed and widens with the aspect ratio', () => {
    const wide = worldSize({ width: 1440, height: 900 })
    const tall = worldSize({ width: 412, height: 915 })
    expect(wide.height).toBeCloseTo(tall.height, 6)
    expect(tall.width / tall.height).toBeCloseTo(412 / 915, 6)
  })
})
