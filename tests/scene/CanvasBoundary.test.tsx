// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CanvasBoundary } from '../../src/scene/CanvasBoundary'
import { useStore } from '../../src/state/store'

function Broken(): never {
  throw new Error('Error creating WebGL context.')
}

beforeEach(() => {
  useStore.getState().setTier('high')
  // React reports what a boundary catches
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('CanvasBoundary', () => {
  it('draws what it wraps and leaves the tier alone', () => {
    render(
      <CanvasBoundary>
        <p>glass</p>
      </CanvasBoundary>,
    )
    expect(screen.getByText('glass')).toBeInTheDocument()
    expect(useStore.getState().tier).toBe('high')
  })

  it('renders nothing on an error, keeps its siblings and drops to the none tier', () => {
    const { container } = render(
      <>
        <CanvasBoundary>
          <p>glass</p>
          <Broken />
        </CanvasBoundary>
        <p>resume</p>
      </>,
    )
    expect(container.innerHTML).toBe('<p>resume</p>')
    expect(useStore.getState().tier).toBe('none')
  })
})
