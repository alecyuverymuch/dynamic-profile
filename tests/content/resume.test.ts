import { it, expect } from 'vitest'
import * as data from '../../src/content/resume'


it('orders institutions', () => expect(data.institutions.map(i => i.id)).toEqual(['accenture', 'troutwood', 'jci', 'cmu', 'uw']))
it('tells every institution in paragraphs, with the skills applied there', () => {
  for (const i of data.institutions) {
    expect(i.paragraphs.length).toBeGreaterThan(0)
    expect(i.applied.length).toBeGreaterThan(0)
  }
})
it('lists every post with a date and a Medium or GitHub URL, none twice', () => {
  expect(data.posts.length).toBeGreaterThan(0)
  expect(new Set(data.posts.map(p => p.url)).size).toBe(data.posts.length)
  for (const p of data.posts) {
    expect(p.date).toMatch(/^[A-Z][a-z]{2} \d{4}$/)
    expect(p.url).toMatch(/^https:\/\/(medium\.com\/@alecyuverymuch\/|github\.com\/alecyuverymuch\/)/)
  }
})
it('gives the GitHub profile', () => expect(data.contact.github).toBe('https://github.com/alecyuverymuch'))
it('publishes no email, phone or PDF', () => expect(Object.keys(data.contact).sort()).toEqual(['github', 'linkedin', 'medium']))
it('has no skills list: skills are told per institution', () => expect('skills' in data).toBe(false))
it('is not Claude-centric in headline positions', () => {
  const lead = [data.summary, ...data.institutions.map(i => i.paragraphs[0].text)]
  lead.forEach(s => expect(s).not.toMatch(/claude|anthropic/i))
})
it('lists the certification plainly', () => expect(data.certifications.some(c => /Claude Certified Architect/.test(c.name))).toBe(true))
