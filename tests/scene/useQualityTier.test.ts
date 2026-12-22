import { expect, it } from 'vitest'
import { detectTier } from '../../src/scene/useQualityTier'

it('none without webgl2', () =>
  expect(detectTier({ webgl2: false, coarsePointer: false, width: 1920, cores: 10 })).toBe('none'))
it('low on coarse pointer', () =>
  expect(detectTier({ webgl2: true, coarsePointer: true, width: 1920, cores: 10 })).toBe('low'))
it('low on narrow viewport', () =>
  expect(detectTier({ webgl2: true, coarsePointer: false, width: 600, cores: 10 })).toBe('low'))
it('low on few cores', () =>
  expect(detectTier({ webgl2: true, coarsePointer: false, width: 1920, cores: 4 })).toBe('low'))
it('high on a normal desktop', () =>
  expect(detectTier({ webgl2: true, coarsePointer: false, width: 1440, cores: 8 })).toBe('high'))
it('high at the bound the brief fixes: fine pointer, 1280 wide, 8 cores', () =>
  expect(detectTier({ webgl2: true, coarsePointer: false, width: 1280, cores: 8 })).toBe('high'))
it('none wins over every other signal', () =>
  expect(detectTier({ webgl2: false, coarsePointer: true, width: 300, cores: 2 })).toBe('none'))
it('low exactly below the width bound, high on it', () => {
  expect(detectTier({ webgl2: true, coarsePointer: false, width: 767, cores: 8 })).toBe('low')
  expect(detectTier({ webgl2: true, coarsePointer: false, width: 768, cores: 8 })).toBe('high')
})
