import { describe, expect, it } from 'vitest'
import { fragmentId } from '../../src/scroll/useScrollTimeline'

describe('fragmentId', () => {
  it('reads the id from a hash', () => {
    expect(fragmentId('#section-cmu')).toBe('section-cmu')
  })
  it('decodes escapes', () => {
    expect(fragmentId('#section%2Dcmu')).toBe('section-cmu')
  })
  it('is empty without a hash', () => {
    expect(fragmentId('')).toBe('')
  })
  it('does not throw on a malformed escape; the page opens at the top', () => {
    expect(() => fragmentId('#%E0%A4%A')).not.toThrow()
    expect(fragmentId('#%E0%A4%A')).toBe('')
  })
})
