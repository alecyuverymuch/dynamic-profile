import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import * as data from '../../src/content/resume'

const cv = readFileSync('../career-ops/cv.md', 'utf8')
const cvLine = (label: string) => cv.match(new RegExp(`\\*\\*${label}:\\*\\*\\s*(.+)`))![1].trim()

it('orders institutions', () => expect(data.institutions.map(i => i.id)).toEqual(['accenture', 'troutwood', 'jci', 'cmu', 'uw']))
it('accenture has 10 engagements with unique ids', () => {
  const e = data.institutions[0].engagements!
  expect(e).toHaveLength(10)
  expect(new Set(e.map(x => x.id)).size).toBe(10)
})
it('omniverse engagement is as detailed as its peers', () => {
  const e = data.institutions[0].engagements!.find(x => /omniverse/i.test(x.title))!
  expect(e.bullets.length).toBeGreaterThanOrEqual(3)
})
it('contains no GitHub URL or mention', () => expect(JSON.stringify(data)).not.toMatch(/github/i))
it('contact matches cv.md', () => {
  expect(data.contact.phone).toBe(cvLine('Phone'))
  expect(data.contact.email).toBe(cvLine('Email'))
})
it('is not Claude-centric in headline positions', () => {
  const lead = [data.summary, data.skills[0].items[0], data.skills[0].items[1], ...data.institutions.map(i => i.bullets[0])]
  lead.forEach(s => expect(s).not.toMatch(/claude|anthropic/i))
})
it('lists the certification plainly', () => expect(data.certifications.some(c => /Claude Certified Architect/.test(c.name))).toBe(true))
