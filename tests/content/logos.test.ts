import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { institutions } from '../../src/content/resume'

describe('institution logos', () => {
  it.each(institutions.map(i => [i.id, i.logo]))('%s has a small one-colour square mark', (_id, logo) => {
    const file = `public${logo}`
    expect(existsSync(file)).toBe(true)
    expect(statSync(file).size).toBeLessThan(5000)
    const svg = readFileSync(file, 'utf8')
    expect(svg).toContain('currentColor')
    // one colour only: nothing but currentColor is painted
    expect(svg).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|url\(/i)
    const [, , , w, h] = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/)!
    expect(w).toBe(h)
    expect(svg).not.toMatch(/<script|<image|href=/i)
  })
})
