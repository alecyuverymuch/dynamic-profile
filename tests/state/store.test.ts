import { beforeEach, it, expect } from 'vitest'
import { useStore } from '../../src/state/store'

beforeEach(() => useStore.setState(useStore.getInitialState()))

it('clamps explode to 0..1', () => {
  useStore.getState().setExplode(2)
  expect(useStore.getState().explode).toBe(1)
  useStore.getState().setExplode(-1)
  expect(useStore.getState().explode).toBe(0)
})
it('clamps pointer to -1..1', () => {
  useStore.getState().setPointer(5, -5)
  expect(useStore.getState().pointer).toEqual({ x: 1, y: -1 })
})
it('hovers social tiles too, and says how', () => {
  useStore.getState().setHovered('github', 'key')
  expect(useStore.getState()).toMatchObject({ hoveredId: 'github', hoverVia: 'key' })
  useStore.getState().setHovered('cmu')
  expect(useStore.getState()).toMatchObject({ hoveredId: 'cmu', hoverVia: 'pointer' })
})
it('sets and clears hovered', () => {
  useStore.getState().setHovered('cmu')
  expect(useStore.getState().hoveredId).toBe('cmu')
  useStore.getState().setHovered(null)
  expect(useStore.getState().hoveredId).toBeNull()
})
it('sets tier and reducedMotion', () => {
  useStore.getState().setTier('low')
  useStore.getState().setReducedMotion(true)
  expect(useStore.getState().tier).toBe('low')
  expect(useStore.getState().reducedMotion).toBe(true)
})
