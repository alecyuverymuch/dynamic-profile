import type { Page } from '@playwright/test'
import type { useStore } from '../src/state/store'

declare global {
  interface Window {
    __ready?: boolean
    __store: typeof useStore
  }
}

/** Opens the hero and waits until the glass scene has loaded its model and drawn. */
export async function openHero(page: Page, query = ''): Promise<void> {
  await page.goto('http://localhost:5173/' + query)
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
}
