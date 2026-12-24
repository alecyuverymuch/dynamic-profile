import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../src/scene/random'
import { CRACK_MOTION, crackPieces, MEND_S, mend, newClock, piecePose, settled, step, strike } from '../../src/scene/tileCrack'
import { CRACK_TIMING, entryFrom } from '../../src/scene/tileFracture'

const pieces = () => {
  const { entry, dir } = entryFrom({ x: -1.2, y: 0.1 })
  return crackPieces(entry, dir, seededRandom(123456789))
}

describe('crack timeline', () => {
  it('runs cracking, held, then mends to done over the set times', () => {
    const c = newClock()
    strike(c, false)
    expect(c.phase).toBe('cracking')
    expect(c.flash).toBe(CRACK_TIMING.edgeFlash[0])
    step(c, CRACK_TIMING.runS + 1e-3)
    expect(c.phase).toBe('held')
    expect(c.t).toBe(1)
    expect(settled(c)).toBe(false)
    step(c, CRACK_TIMING.flashS)
    expect(settled(c)).toBe(true)
    expect(c.flash).toBeCloseTo(CRACK_TIMING.edgeFlash[1], 6)
    mend(c, false)
    expect(c.phase).toBe('mending')
    step(c, CRACK_TIMING.settleS - CRACK_MOTION.frostLead - 1e-3)
    // the frost has not started; the pieces have nearly settled
    expect(c.front).toBe(-1)
    step(c, CRACK_TIMING.mendFrostS / 2)
    expect(c.front).toBeGreaterThan(0)
    expect(c.front).toBeLessThan(CRACK_MOTION.frontEnd)
    expect(c.open).toBe(0)
    step(c, MEND_S)
    expect(c.phase).toBe('done')
  })

  it('reduced motion: there at once with no flash, gone at once', () => {
    const c = newClock()
    strike(c, true)
    expect(c).toMatchObject({ phase: 'held', t: 1, open: 1, flash: CRACK_TIMING.edgeFlash[1] })
    expect(settled(c)).toBe(true)
    mend(c, true)
    expect(c.phase).toBe('done')
  })
})

describe('piece pose', () => {
  it('is the identity before the crack reaches a piece and once settled', () => {
    const { pieces: all, reach } = pieces()
    const m = new THREE.Matrix4()
    for (const p of all) {
      expect(piecePose(p, { t: 0, open: 1 }, reach, null, m).equals(new THREE.Matrix4())).toBe(true)
      piecePose(p, { t: 1, open: 0 }, reach, null, m)
      m.elements.forEach((v, k) => expect(v).toBeCloseTo(new THREE.Matrix4().elements[k], 9))
    }
  })

  it('moves each piece out along its way and lifts it, by the prototype amounts', () => {
    const { pieces: all, reach } = pieces()
    const m = new THREE.Matrix4()
    for (const p of all) {
      piecePose(p, { t: 1, open: 1 }, reach, null, m)
      const centre = new THREE.Vector3(p.centroid.x, p.centroid.y, 0).applyMatrix4(m)
      const away = (CRACK_MOTION.out[0] + CRACK_MOTION.out[1] * p.push)
      expect(centre.x - p.centroid.x).toBeCloseTo(p.dir.x * away, 9)
      expect(centre.y - p.centroid.y).toBeCloseTo(p.dir.y * away, 9)
      expect(centre.z).toBeCloseTo(CRACK_MOTION.lift * p.lift, 9)
    }
  })

  it('presses pieces under the pointer in, and leaves far ones alone', () => {
    const { pieces: all, reach } = pieces()
    const m = new THREE.Matrix4()
    const near = all.reduce((a, b) => (Math.hypot(a.centroid.x, a.centroid.y) < Math.hypot(b.centroid.x, b.centroid.y) ? a : b))
    const z = (pointer: { x: number; y: number } | null) =>
      new THREE.Vector3(near.centroid.x, near.centroid.y, 0).applyMatrix4(piecePose(near, { t: 1, open: 1 }, reach, pointer, m)).z
    expect(z(near.centroid)).toBeCloseTo(z(null) - CRACK_MOTION.pressDepth, 9)
    expect(z({ x: near.centroid.x + 2, y: near.centroid.y })).toBeCloseTo(z(null), 9)
  })
})
