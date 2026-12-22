// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { certifications, posts, projects, skills } from '../../src/content/resume'
import { Extras } from '../../src/sections/Extras'

beforeEach(() => {
  render(<Extras />)
})
afterEach(cleanup)

const panel = (name: string) => screen.getByRole('region', { name })

it('has the four headings in order, each naming a panel', () => {
  expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual([
    'Skills',
    'Certifications',
    'Projects',
    'Writing',
  ])
  for (const name of ['Skills', 'Certifications', 'Projects', 'Writing']) {
    expect(panel(name)).toHaveClass('section-panel', 'glass-panel', 'extra')
  }
})

it('lists every skill under its group', () => {
  for (const { label, items } of skills) {
    expect(within(panel('Skills')).getByText(label)).toBeInTheDocument()
    for (const item of items) expect(within(panel('Skills')).getByText(item)).toBeInTheDocument()
  }
})

it('shows two certifications and two projects in full', () => {
  expect(within(panel('Certifications')).getAllByRole('listitem')).toHaveLength(2)
  for (const c of certifications)
    for (const text of [c.name, c.issuer, c.dates])
      expect(within(panel('Certifications')).getByText(text)).toBeInTheDocument()
  expect(within(panel('Projects')).getAllByRole('listitem')).toHaveLength(2)
  for (const p of projects)
    for (const text of [p.title, p.context, p.dates, p.description])
      expect(within(panel('Projects')).getByText(text)).toBeInTheDocument()
})

it('links the three posts, in a new tab', () => {
  const links = within(panel('Writing')).getAllByRole('link')
  expect(links.map(a => [a.textContent, a.getAttribute('href')])).toEqual(posts.map(p => [p.title, p.url]))
  links.forEach(a => {
    expect(a).toHaveAttribute('target', '_blank')
    expect(a).toHaveAttribute('rel', 'noopener noreferrer')
  })
})
