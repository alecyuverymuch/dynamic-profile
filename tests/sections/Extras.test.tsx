// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { certifications, posts, skills } from '../../src/content/resume'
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
    'Writing',
  ])
  for (const name of ['Skills', 'Certifications', 'Writing']) {
    expect(panel(name)).toHaveClass('section-panel', 'glass-panel', 'extra')
  }
})

it('lists every skill under its group', () => {
  for (const { label, items } of skills) {
    expect(within(panel('Skills')).getByText(label)).toBeInTheDocument()
    for (const item of items) expect(within(panel('Skills')).getByText(item)).toBeInTheDocument()
  }
})

it('shows two certifications in full', () => {
  expect(within(panel('Certifications')).getAllByRole('listitem')).toHaveLength(2)
  for (const c of certifications)
    for (const text of [c.name, c.issuer, c.dates])
      expect(within(panel('Certifications')).getByText(text)).toBeInTheDocument()
})

it('has no Projects block: projects are told in the education paragraphs', () => {
  expect(screen.queryByRole('heading', { name: /projects/i })).toBeNull()
  expect(document.getElementById('section-projects')).toBeNull()
})

it('lists all nine posts newest first, each with its date, linking in a new tab', () => {
  const items = within(panel('Writing')).getAllByRole('listitem')
  expect(items).toHaveLength(9)
  items.forEach((item, n) => {
    const link = within(item).getByRole('link', { name: posts[n].title })
    expect(link).toHaveAttribute('href', posts[n].url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(item).getByText(posts[n].date)).toBeInTheDocument()
  })
  const months = items.map((_, n) => Date.parse(`1 ${posts[n].date}`))
  expect(months).toEqual([...months].sort((a, b) => b - a))
})
