// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { institutions } from '../../src/content/resume'
import { InstitutionSection } from '../../src/sections/InstitutionSection'

const section = (id: string) => document.getElementById(`section-${id}`)!

beforeEach(() => {
  render(
    <>
      {institutions.map(i => (
        <InstitutionSection key={i.id} institution={i} />
      ))}
    </>,
  )
})
afterEach(cleanup)

describe('InstitutionSection', () => {
  it('renders five sections in order with ids', () => {
    expect([...document.querySelectorAll('section')].map(s => s.id)).toEqual([
      'section-accenture',
      'section-troutwood',
      'section-jci',
      'section-cmu',
      'section-uw',
    ])
  })

  it('names each section by its focusable h2 and marks it as a panel', () => {
    for (const { id, name, role, location, dates } of institutions) {
      const el = section(id)
      const heading = within(el).getByRole('heading', { level: 2, name })
      expect(heading).toHaveAttribute('tabindex', '-1')
      expect(el).toHaveAttribute('aria-labelledby', heading.id)
      expect(el).toHaveClass('section-panel', 'glass-panel')
      for (const text of [role, location, dates]) expect(within(el).getByText(text)).toBeInTheDocument()
    }
  })

  it('puts every bullet in the DOM as text', () => {
    institutions.forEach(i => {
      i.bullets.forEach(b => expect(screen.getAllByText(b, { exact: false }).length).toBeGreaterThan(0))
      i.engagements?.forEach(e =>
        e.bullets.forEach(b => expect(section(i.id).textContent).toContain(b)),
      )
    })
  })

  it('accenture shows 10 engagement buttons collapsed', () => {
    const buttons = within(section('accenture')).getAllByRole('button')
    expect(buttons).toHaveLength(10)
    buttons.forEach(b => expect(b).toHaveAttribute('aria-expanded', 'false'))
  })

  it('non-accenture sections have no engagement buttons', () => {
    for (const { id } of institutions.slice(1)) expect(within(section(id)).queryAllByRole('button')).toHaveLength(0)
  })

  it('each section has an empty data-dock anchor', () => {
    for (const { id } of institutions) {
      const dock = section(id).querySelector(`span[data-dock="${id}"]`)
      expect(dock).toBeEmptyDOMElement()
      expect(dock).toHaveAttribute('aria-hidden', 'true')
    }
    expect(document.querySelectorAll('[data-dock]')).toHaveLength(5)
  })

  it('mentions no code host', () => {
    expect(document.body.innerHTML).not.toMatch(/github/i)
  })
})
