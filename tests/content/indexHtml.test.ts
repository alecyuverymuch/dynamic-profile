// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contact, summary } from '../../src/content/resume'

const source = readFileSync('index.html', 'utf8')
// parsed with scripting off, so that the noscript block is elements rather than text
const page = new DOMParser().parseFromString(source, 'text/html')
const meta = (selector: string) => page.querySelector(`meta[${selector}]`)?.getAttribute('content')

describe('index.html', () => {
  it('tells a visitor without JavaScript who this is and how to reach them', () => {
    const block = page.querySelector('noscript')!
    expect(block.textContent).toContain('Alec Yu')
    expect(block.textContent).toContain(summary)
    expect([...block.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual([
      `mailto:${contact.email}`,
      `tel:${contact.phone.replace(/[^+\d]/g, '')}`,
      contact.linkedin,
      contact.medium,
      contact.resumePdf,
    ])
  })

  it('describes itself to link previews, with no image or URL until there is a domain', () => {
    expect(meta('property="og:title"')).toBe('Alec Yu')
    expect(meta('property="og:description"')).toBe(summary)
    expect(meta('property="og:type"')).toBe('website')
    expect(meta('name="twitter:card"')).toBe('summary')
    expect(page.querySelector('meta[property="og:image"], meta[property="og:url"]')).toBeNull()
  })

  it('does not mention GitHub', () => {
    expect(source).not.toMatch(/github/i)
  })
})
