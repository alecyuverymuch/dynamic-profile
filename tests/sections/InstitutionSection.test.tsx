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

  it('renders each paragraph as its own <p>, in order, with the lead run into it', () => {
    for (const { id, paragraphs } of institutions) {
      const rendered = [...section(id).querySelectorAll('.institution__prose p')]
      expect(rendered).toHaveLength(paragraphs.length)
      paragraphs.forEach(({ lead, text, link }, n) => {
        const p = rendered[n]
        const whole = [lead, text, link?.label].filter(Boolean).join(' ')
        expect(p.textContent).toBe(whole)
        if (lead) {
          expect(p.firstElementChild?.tagName).toBe('STRONG')
          expect(p.firstElementChild).toHaveTextContent(lead)
        } else expect(p.querySelector('strong')).toBeNull()
      })
    }
    // no bullets for the prose, and no heading of a lead's own
    expect(document.querySelectorAll('.institution__prose li')).toHaveLength(0)
    expect(document.querySelectorAll('h3')).toHaveLength(0)
  })

  it('links a paragraph that has one, after its text, in a new tab', () => {
    const expected = institutions.find(i => i.id === 'cmu')!.paragraphs.find(p => p.link)!.link!
    const link = within(section('cmu')).getByRole('link', { name: expected.label })
    expect(link).toHaveAttribute('href', expected.href)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link.parentElement?.tagName).toBe('P')
    expect(link.parentElement?.lastElementChild).toBe(link)
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('ends each panel with one labelled line of applied skills', () => {
    for (const { id, applied } of institutions) {
      const line = section(id).querySelector('.institution__applied') as HTMLElement
      expect(section(id).lastElementChild).toBe(line)
      expect(within(line).getByText('Applied')).toBeInTheDocument()
      const list = within(line).getByRole('list', { name: 'Applied' })
      expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual(applied)
    }
  })

  it('has no buttons: nothing in a panel opens or closes', () => {
    for (const { id } of institutions) expect(within(section(id)).queryAllByRole('button')).toHaveLength(0)
  })

  it('each section has an empty data-dock anchor', () => {
    for (const { id } of institutions) {
      const dock = section(id).querySelector(`span[data-dock="${id}"]`)
      expect(dock).toBeEmptyDOMElement()
      expect(dock).toHaveAttribute('aria-hidden', 'true')
    }
    expect(document.querySelectorAll('[data-dock]')).toHaveLength(5)
  })
})
