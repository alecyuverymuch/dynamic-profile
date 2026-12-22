// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contact } from '../../src/content/resume'
import { Extras } from '../../src/sections/Extras'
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
    expect(screen.getByRole('link', { name: /medium/i })).toHaveAttribute(
      'href',
      expect.stringContaining('medium.com/@alecyuverymuch'),
    )
  })

  it('shows the phone number readably and opens social links in a new tab', () => {
    expect(screen.getByRole('link', { name: '+1 414 915 9858' })).toBeInTheDocument()
    for (const name of [/linkedin/i, /medium/i]) {
      const a = screen.getByRole('link', { name })
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })

  it('offers the PDF and keeps a hidden place for the globe', () => {
    expect(screen.getByRole('link', { name: /download/i })).toHaveAttribute('href', contact.resumePdf)
    const globe = document.querySelector('.footer-globe')
    expect(globe).toBeEmptyDOMElement()
    expect(globe).toHaveAttribute('aria-hidden', 'true')
  })
})

it('no github link anywhere in footer or extras', () => {
  render(
    <>
      <Extras />
      <Footer />
    </>,
  )
  document.querySelectorAll('a').forEach(a => expect(a.href).not.toMatch(/github/i))
  expect(document.body.innerHTML).not.toMatch(/github/i)
})
