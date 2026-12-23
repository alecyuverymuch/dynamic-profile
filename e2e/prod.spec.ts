import { expect, test } from '@playwright/test'
import { contact, summary } from '../src/content/resume'

/**
 * A smoke test of the production build (`vite preview`, the `prod` project). The DEV-only
 * hooks (`window.__ready` and the rest) do not exist there: only what a visitor sees.
 */
test.setTimeout(180_000)

test('the built page loads, a tile leads to its section, and nothing goes wrong or off site', async ({ page, baseURL }) => {
  const problems: string[] = []
  const elsewhere: string[] = []
  page.on('pageerror', e => problems.push(String(e)))
  page.on('console', message => {
    if (message.type() !== 'error' && message.type() !== 'warning') return
    // R3F still uses THREE.Clock
    if (/THREE\.Clock\b.*deprecated/.test(message.text())) return
    // the software renderer the tests draw with talking about its own speed
    if (/GL Driver Message .*GPU stall due to ReadPixels/.test(message.text())) return
    problems.push(`${message.type()}: ${message.text()}`)
  })
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.origin !== new URL(baseURL!).origin)
      elsewhere.push(request.url())
  })

  const model = page.waitForResponse(r => r.url().endsWith('.glb'), { timeout: 90_000 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Alec Yu' })).toBeAttached()
  await expect(page.locator('[data-hero-summary]')).toHaveText(summary)
  // the live scene, not the still image
  expect((await model).ok()).toBe(true)
  await expect(page.locator('.glass-scene canvas')).toBeVisible()
  await expect(page.locator('img[data-hero-fallback]')).toHaveCount(0)

  const heading = page.locator('#section-cmu h2')
  await expect(heading).not.toBeInViewport()
  await page.getByRole('button', { name: 'Go to Carnegie Mellon University' }).click()
  await expect(heading).toBeInViewport({ timeout: 90_000 })
  await expect.poll(() => page.locator('#section-cmu').evaluate(el => getComputedStyle(el).opacity), { timeout: 30_000 }).toBe('1')

  expect(problems).toEqual([])
  expect(elsewhere).toEqual([])
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the name, the summary and the ways to get in touch are there', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Alec Yu' })).toBeVisible()
    // by role: text locators pass over what is inside <noscript>
    await expect(page.getByRole('paragraph')).toHaveText(summary)
    await expect(page.getByRole('paragraph')).toBeVisible()
    for (const [name, href] of [
      ['GitHub', contact.github],
      ['LinkedIn', contact.linkedin],
      ['Medium', contact.medium],
      ['Resume (PDF)', contact.resumePdf],
    ])
      await expect(page.getByRole('link', { name })).toHaveAttribute('href', href)
    expect((await page.request.get(contact.resumePdf)).ok()).toBe(true)
    await page.screenshot({ path: 'e2e/shots/prod-noscript.png' })
  })
})
