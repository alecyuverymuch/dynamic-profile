// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contact } from '../../src/content/resume'
import { Footer } from '../../src/sections/Footer'

afterEach(cleanup)

describe('Footer', () => {
  beforeEach(() => {
    render(<Footer />)
  })

  it('footer links', () => {
    expect(screen.getByRole('link', { name: /linkedin/i })).toHaveAttribute(
      'href',
      expect.stringContaining('linkedin.com/in/alec-yu-03a161b6'),
    )
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', contact.github)
    expect(screen.getByRole('link', { name: /medium/i })).toHaveAttribute(
      'href',
      expect.stringContaining('medium.com/@alecyuverymuch'),
    )
  })

  it('opens social links in a new tab', () => {
    for (const name of [/github/i, /linkedin/i, /medium/i]) {
      const a = screen.getByRole('link', { name })
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })

  it('publishes no email, phone or PDF, and shows the globe', () => {
    expect(screen.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual([contact.github, contact.linkedin, contact.medium])
    expect(document.body.innerHTML).not.toMatch(/mailto:|tel:|\.pdf|@gmail/)
    expect(screen.getByRole('img', { name: 'Rotating globe' })).toHaveClass('footer-globe')
  })
})
