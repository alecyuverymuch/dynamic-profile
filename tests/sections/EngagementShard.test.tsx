// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { institutions } from '../../src/content/resume'
import { EngagementShard } from '../../src/sections/EngagementShard'

const [first, second] = institutions[0].engagements!

afterEach(cleanup)

function open(engagement = first) {
  render(<EngagementShard engagement={engagement} />)
  const button = screen.getByRole('button')
  const detail = document.getElementById(button.getAttribute('aria-controls')!)!
  return { button, detail }
}

describe('EngagementShard', () => {
  it('is a button named by the title, with the domain', () => {
    const { button } = open()
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveTextContent(first.title)
    expect(button).toHaveTextContent(first.domain!)
  })

  it('collapsed detail stays findable', () => {
    const { detail } = open()
    expect(detail).toHaveAttribute('hidden', 'until-found')
    first.bullets.forEach(b => expect(detail).toHaveTextContent(b))
  })

  it('click toggles', () => {
    const { button, detail } = open()
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(detail).not.toHaveAttribute('hidden')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(detail).toHaveAttribute('hidden', 'until-found')
  })

  it('expands when find-in-page matches inside it', () => {
    const { button, detail } = open()
    act(() => {
      detail.dispatchEvent(new Event('beforematch', { bubbles: true }))
    })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(detail).not.toHaveAttribute('hidden')
  })

  it('cuts its shape from the id, the same every time', () => {
    const cut = (engagement = first) => {
      const value = open(engagement).button.style.getPropertyValue('--cut')
      cleanup()
      return value
    }
    expect(cut()).toMatch(/^polygon\(/)
    expect(cut()).toBe(cut())
    expect(cut()).not.toBe(cut(second))
  })
})
