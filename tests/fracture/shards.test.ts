// @vitest-environment node
import { it, expect } from 'vitest'
import { readGlb } from './glb'

const hi = readGlb('public/models/shards.glb'), lo = readGlb('public/models/shards-low.glb')

it('high shard count within range', () => { expect(hi.meshNodes.length).toBeGreaterThanOrEqual(100); expect(hi.meshNodes.length).toBeLessThanOrEqual(260) })
it('low shard count within range', () => { expect(lo.meshNodes.length).toBeGreaterThanOrEqual(40); expect(lo.meshNodes.length).toBeLessThanOrEqual(100) })
it('every mesh is named shard_###', () => [...hi.meshNodes, ...lo.meshNodes].forEach(n => expect(n.name).toMatch(/^shard_\d{3}$/)))
it('each shard has face and edge materials', () => hi.meshNodes.forEach(n => expect([...n.materialNames].sort()).toEqual(['glass_edge','glass_face'])))
it('origin is inside each shard local bounds in XY', () => hi.meshNodes.forEach(n => { expect(n.localMin[0]).toBeLessThanOrEqual(0); expect(n.localMax[0]).toBeGreaterThanOrEqual(0); expect(n.localMin[1]).toBeLessThanOrEqual(0); expect(n.localMax[1]).toBeGreaterThanOrEqual(0) }))
it('pane is in XY with thin Z', () => { expect(hi.worldExtent[0]).toBeGreaterThan(150); expect(hi.worldExtent[2]).toBeLessThan(8) })
it('impact is at origin: a splinter sits within 3 units of origin', () => expect(Math.min(...hi.meshNodes.map(n => Math.hypot(n.translation[0], n.translation[1])))).toBeLessThan(3))
it('size budgets', () => { expect(hi.bytes).toBeLessThan(3_000_000); expect(lo.bytes).toBeLessThan(1_000_000) })
