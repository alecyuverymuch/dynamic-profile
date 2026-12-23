// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AsciiGlobe } from '../../src/sections/AsciiGlobe'
import { useStore } from '../../src/state/store'

const globe = () => screen.getByRole('img', { name: /globe/i })
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  useStore.getState().setReducedMotion(false)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('AsciiGlobe', () => {
  it('is a decorative image that cannot be focused', () => {
    render(<AsciiGlobe />)
    expect(globe()).toHaveAccessibleName('Rotating globe')
    expect(globe().tagName).toBe('PRE')
    expect(globe()).not.toHaveAttribute('tabindex')
    expect(globe().textContent!.trim()).not.toBe('')
  })

  it('turns', () => {
    render(<AsciiGlobe />)
    const before = globe().textContent
    advance(500)
    expect(globe().textContent).not.toBe(before)
  })

  it('holds still under reduced motion', () => {
    useStore.getState().setReducedMotion(true)
    render(<AsciiGlobe />)
    expect(globe()).toHaveAccessibleName('Globe')
    const before = globe().textContent
    expect(before!.trim()).not.toBe('')
    advance(1000)
    expect(globe().textContent).toBe(before)
  })

  it('pauses while offscreen and stops watching when unmounted', () => {
    let report: (visible: boolean) => void = () => {}
    const disconnect = vi.fn()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
          report = isIntersecting => cb([{ isIntersecting }])
        }
        observe() {}
        disconnect = disconnect
      },
    )
    const { unmount } = render(<AsciiGlobe />)
    const still = globe().textContent
    advance(1000)
    expect(globe().textContent).toBe(still)
    expect(vi.getTimerCount()).toBe(0)

    act(() => report(true))
    advance(500)
    expect(globe().textContent).not.toBe(still)

    act(() => report(false))
    expect(vi.getTimerCount()).toBe(0)

    unmount()
    expect(disconnect).toHaveBeenCalled()
  })
})
