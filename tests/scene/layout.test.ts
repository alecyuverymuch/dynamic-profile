import { describe, expect, it } from 'vitest'
import {
  CAMERA,
  MAX_TILT,
  NAME_INK,
  SOCIAL,
  arcPositions,
  heroLayout,
  heroPixels,
  pixelsPerUnit,
  ringPositions,
  tiltedNameBox,
  toPixels,
  worldSize,
} from '../../src/scene/layout'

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

type Rect = { minX: number; maxX: number; minY: number; maxY: number }
const rect = ([x, y]: [number, number], w: number, h: number): Rect => ({
  minX: x - w / 2,
  maxX: x + w / 2,
  minY: y - h / 2,
  maxY: y + h / 2,
})
const intersects = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY

const VIEWPORTS: [number, number][] = [
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [320, 568],
]

describe('icon ring', () => {
  it('ring is even, first at top, clockwise', () => {
    const p = ringPositions(5, 15)
    expect(p).toHaveLength(5)
    expect(p[0][0]).toBeCloseTo(0)
    expect(p[0][1]).toBeCloseTo(15)
    expect(p[1][0]).toBeGreaterThan(0)
    p.forEach(([x, y]) => expect(Math.hypot(x, y)).toBeCloseTo(15))
    const gaps = p.map((a, i) => Math.hypot(a[0] - p[(i + 1) % 5][0], a[1] - p[(i + 1) % 5][1]))
    gaps.forEach(g => expect(g).toBeCloseTo(gaps[0]))
  })
})

describe('social arc', () => {
  it('three points, symmetric about straight down, 40 degrees apart, left to right', () => {
    const p = arcPositions(3, 30)
    expect(p).toHaveLength(3)
    expect(p[1][0]).toBeCloseTo(0)
    expect(p[1][1]).toBeCloseTo(-30)
    expect(p[0][0]).toBeCloseTo(-p[2][0])
    expect(p[0][1]).toBeCloseTo(p[2][1])
    expect(p[0][0]).toBeLessThan(0)
    p.forEach(([x, y]) => expect(Math.hypot(x, y)).toBeCloseTo(30))
    // the outer two at 130 and 50 degrees, clockwise from 3 o'clock with y down
    expect((Math.atan2(-p[0][1], p[0][0]) * 180) / Math.PI).toBeCloseTo(130)
    expect((Math.atan2(-p[2][1], p[2][0]) * 180) / Math.PI).toBeCloseTo(50)
  })
})

describe('hero layout', () => {
  it('uses the prototype ring and tile at the 1440x900 baseline', () => {
    const L = heroLayout({ width: 1440, height: 900 })
    expect(L.ringRadius).toBe(15)
    expect(L.tileSize).toBe(7)
  })

  it.each(VIEWPORTS)('no tile touches the name and all stay in view at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const W = worldSize({ width: w, height: h })
    const name = rect(L.namePos, NAME_INK.width * L.nameScale, NAME_INK.height * L.nameScale)
    ringPositions(5, L.ringRadius).forEach(([x, y]) => {
      const t = rect([L.impact[0] + x, L.impact[1] + y], L.tileSize, L.tileSize)
      expect(intersects(t, name)).toBe(false)
      expect(t.minX).toBeGreaterThan(-W.width / 2)
      expect(t.maxX).toBeLessThan(W.width / 2)
      expect(t.minY).toBeGreaterThan(-W.height / 2)
      expect(t.maxY).toBeLessThan(W.height / 2)
    })
  })

  it.each(VIEWPORTS)('the whole name and the impact are in view at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const W = worldSize({ width: w, height: h })
    const name = rect(L.namePos, NAME_INK.width * L.nameScale, NAME_INK.height * L.nameScale)
    expect(name.minX).toBeGreaterThan(-W.width / 2)
    expect(name.maxX).toBeLessThan(W.width / 2)
    expect(name.minY).toBeGreaterThan(-W.height / 2)
    expect(name.maxY).toBeLessThan(W.height / 2)
    expect(Math.abs(L.impact[0])).toBeLessThan(W.width / 2)
    expect(Math.abs(L.impact[1])).toBeLessThan(W.height / 2)
  })

  it.each(VIEWPORTS)('the name stays in view at full pointer tilt at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const W = worldSize({ width: w, height: h })
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        const box = tiltedNameBox(L, { x: x * MAX_TILT.x, y: y * MAX_TILT.y })
        expect(box.minX).toBeGreaterThan(-W.width / 2)
        expect(box.maxX).toBeLessThan(W.width / 2)
        expect(box.minY).toBeGreaterThan(-W.height / 2)
        expect(box.maxY).toBeLessThan(W.height / 2)
      }
  })

  it.each(VIEWPORTS)('the name is large, and low and left of the impact, at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const W = worldSize({ width: w, height: h })
    expect(L.namePos[1]).toBeLessThan(L.impact[1])
    // on a phone the name spans the width, so it is centred under the impact, not left of it
    expect(L.namePos[0]).toBeLessThan(L.impact[0] + 0.5)
    expect(L.namePos[1]).toBeLessThan(0)
    // the name spans at least 44% of the viewport's width, or two fifths of its height
    const wide = (NAME_INK.width * L.nameScale) / W.width
    const tall = (NAME_INK.height * L.nameScale) / W.height
    expect(Math.max(wide / 0.44, tall / 0.4)).toBeGreaterThanOrEqual(1)
  })

  const socialRects = (L: ReturnType<typeof heroLayout>) =>
    arcPositions(3, L.socialRadius).map(([x, y]) =>
      rect([L.impact[0] + x, L.impact[1] + y], L.tileSize * SOCIAL.tile, L.tileSize * SOCIAL.tile),
    )
  const ringRects = (L: ReturnType<typeof heroLayout>) =>
    ringPositions(5, L.ringRadius).map(([x, y]) => rect([L.impact[0] + x, L.impact[1] + y], L.tileSize, L.tileSize))

  it.each(VIEWPORTS)('the social tiles are an outer layer a band apart, in view, touching neither the name nor a ring tile at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const W = worldSize({ width: w, height: h })
    const name = rect(L.namePos, NAME_INK.width * L.nameScale, NAME_INK.height * L.nameScale)
    const socials = socialRects(L)
    // a wide empty band between the layers: 1.85 to 2.05 times the ring's radius, and at
    // least half a ring tile of space between any social tile and any ring tile
    expect(L.socialRadius / L.ringRadius).toBeGreaterThanOrEqual(1.85 - 1e-9)
    for (const t of socials)
      for (const r of ringRects(L))
        expect(Math.hypot(Math.max(0, t.minX - r.maxX, r.minX - t.maxX), Math.max(0, t.minY - r.maxY, r.minY - t.maxY))).toBeGreaterThanOrEqual(
          L.tileSize / 2,
        )
    expect(L.socialRadius / L.ringRadius).toBeLessThanOrEqual(2.05 + 1e-9)
    socials.forEach((t, i) => {
      expect(intersects(t, name)).toBe(false)
      for (const r of ringRects(L)) expect(intersects(t, r)).toBe(false)
      for (const o of socials.slice(i + 1)) expect(intersects(t, o)).toBe(false)
      expect(t.minX).toBeGreaterThan(-W.width / 2)
      expect(t.maxX).toBeLessThan(W.width / 2)
      expect(t.minY).toBeGreaterThan(-W.height / 2)
      expect(t.maxY).toBeLessThan(W.height / 2)
    })
  })

  it.each(VIEWPORTS)('a lower ring tile leaving sideways passes under no social tile at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const ring = ringRects(L)
    const lowest = Math.min(ring[2].minY, ring[3].minY)
    for (const t of socialRects(L)) expect(t.maxY).toBeLessThan(lowest)
  })

  it('keeps the full ring and a wide arc on the big desktops', () => {
    for (const [w, h] of [
      [1440, 900],
      [1920, 1080],
      [1280, 720],
    ]) {
      const L = heroLayout({ width: w, height: h })
      expect(L.tileSize).toBe(7)
      expect(L.socialRadius / L.ringRadius).toBeGreaterThanOrEqual(1.85 - 1e-9)
    }
  })

  it.each(VIEWPORTS)('tiles do not overlap each other at %ix%i', (w, h) => {
    const L = heroLayout({ width: w, height: h })
    const tiles = ringPositions(5, L.ringRadius).map(p => rect(p, L.tileSize, L.tileSize))
    tiles.forEach((a, i) => tiles.slice(i + 1).forEach(b => expect(intersects(a, b)).toBe(false)))
  })

  it.each(VIEWPORTS)('in pixels, the name\'s reach holds its rest box and stays in view at %ix%i', (w, h) => {
    const P = heroPixels({ width: w, height: h })
    expect(P.tiles).toHaveLength(5)
    expect(P.socials).toHaveLength(3)
    expect(P.socialSize).toBeCloseTo(P.tileSize * SOCIAL.tile)
    expect(P.nameReach.left).toBeLessThanOrEqual(P.name.left)
    expect(P.nameReach.bottom).toBeGreaterThanOrEqual(P.name.bottom)
    expect(P.nameReach.left).toBeGreaterThan(0)
    expect(P.nameReach.right).toBeLessThan(w)
    expect(P.nameReach.top).toBeGreaterThan(0)
    // room is left under it for the summary line
    expect(h - P.nameReach.bottom).toBeGreaterThan(44)
  })

  it('maps world units to pixels with the origin at the centre and y up', () => {
    const v = { width: 1440, height: 900 }
    expect(toPixels(v, [0, 0])).toEqual([720, 450])
    const top = toPixels(v, [0, worldSize(v).height / 2])
    expect(top[1]).toBeCloseTo(0)
    expect(pixelsPerUnit(v)).toBeCloseTo(900 / worldSize(v).height)
  })
})
