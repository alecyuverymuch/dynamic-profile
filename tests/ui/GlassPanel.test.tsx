// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { GlassPanel } from '../../src/ui/GlassPanel'

afterEach(cleanup)

describe('GlassPanel', () => {
  it('is a div holding its children by default', () => {
    render(<GlassPanel>inside</GlassPanel>)
    expect(screen.getByText('inside').tagName).toBe('DIV')
    expect(screen.getByText('inside')).toHaveClass('glass-panel')
  })

  it('takes a tag, extra classes and attributes', () => {
    render(
      <GlassPanel as="section" className="section-panel" id="x">
        inside
      </GlassPanel>,
    )
    const panel = screen.getByText('inside')
    expect(panel.tagName).toBe('SECTION')
    expect(panel).toHaveClass('glass-panel', 'section-panel')
    expect(panel).toHaveAttribute('id', 'x')
  })
})
