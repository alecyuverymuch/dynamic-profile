// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contact } from '../../src/content/resume'
import { Footer } from '../../src/sections/Footer'

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

afterEach(cleanup)

describe('Footer', () => {
  beforeEach(() => {
    render(<Footer />)
  })

  it('footer links', () => {
    expect(screen.getByRole('link', { name: /call|phone|\+?\d/i })).toHaveAttribute(
      'href',
      `tel:${contact.phone.replace(/[^+\d]/g, '')}`,
    )
    expect(screen.getByRole('link', { name: new RegExp(escapeRe(contact.email)) })).toHaveAttribute(
      'href',
      `mailto:${contact.email}`,
    )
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

  it('shows the phone number readably and opens social links in a new tab', () => {
    expect(screen.getByRole('link', { name: '+1 414 915 9858' })).toBeInTheDocument()
    for (const name of [/github/i, /linkedin/i, /medium/i]) {
      const a = screen.getByRole('link', { name })
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })

  it('offers the PDF and shows the globe', () => {
    expect(screen.getByRole('link', { name: /download/i })).toHaveAttribute('href', contact.resumePdf)
    expect(screen.getByRole('img', { name: 'Rotating globe' })).toHaveClass('footer-globe')
  })
})
