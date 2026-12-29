// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { certifications, posts, projects } from '../../src/content/resume'
import { Extras } from '../../src/sections/Extras'

beforeEach(() => {
  render(<Extras />)
})
afterEach(cleanup)

const panel = (name: string) => screen.getByRole('region', { name })

it('has the three headings in order, each naming a panel', () => {
  expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Certifications', 'Side projects', 'Writing'])
  for (const name of ['Certifications', 'Side projects', 'Writing']) {
    expect(panel(name)).toHaveClass('section-panel', 'glass-panel', 'extra')
  }
})

it('has no Skills block: the skills are told in each panel\'s applied line', () => {
  expect(screen.queryByRole('heading', { name: /skills/i })).toBeNull()
  expect(document.getElementById('section-skills')).toBeNull()
})

it('shows two certifications in full', () => {
  expect(within(panel('Certifications')).getAllByRole('listitem')).toHaveLength(2)
  for (const c of certifications)
    for (const text of [c.name, c.issuer, c.dates])
      expect(within(panel('Certifications')).getByText(text)).toBeInTheDocument()
})

it('lists each side project with its description, linking in a new tab', () => {
  const items = within(panel('Side projects')).getAllByRole('listitem')
  expect(items).toHaveLength(projects.length)
  items.forEach((item, n) => {
    const link = within(item).getByRole('link', { name: projects[n].title })
    expect(link).toHaveAttribute('href', projects[n].url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(item).getByText(projects[n].description)).toBeInTheDocument()
  })
})

it('lists every post newest first, each with its date, linking in a new tab', () => {
  const items = within(panel('Writing')).getAllByRole('listitem')
  expect(items).toHaveLength(posts.length)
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
