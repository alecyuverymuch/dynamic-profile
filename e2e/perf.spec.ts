import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

/**
 * Performance budgets.
 *
 * Always run: the bundle and model sizes, and that the page asks no host but its own.
 *
 * Frame times run only with `PERF=1`, and are only held to the budget on a real GPU:
 *
 *   PERF=1 npx playwright test e2e/perf.spec.ts --project=desktop --headed --workers=1
 *
 * One worker: run side by side, the headed windows share the GPU and every number
 * doubles.
 *
 * `PERF=1` launches Chromium on the Mac's GPU (ANGLE Metal) instead of the software
 * renderer the other specs use. Under the software renderer (no PERF, or a machine
 * without a GPU) the numbers are written to e2e/shots/t12-perf.json and the console, as
 * a lower bound, but not asserted. Each sample is the first scroll of a fresh page: a
 * 4 s scroll from the top to the end of the page at 1440x900, driven inside the page
 * one step per frame, with `requestAnimationFrame` deltas recorded.
 */
const PERF = !!process.env.PERF
const METAL = ['--use-angle=metal', '--ignore-gpu-blocklist']

/** Budgets. The builder may tighten them, never loosen them. */
const BUDGET = {
  /** p95 frame, high tier, real GPU. */
  highP95: 20,
  /** p95 frame, low tier under 4x CPU throttle, real GPU. */
  lowP95: 20,
  /** The longest single frame of the first scroll (the hitch guard), high tier, real GPU. */
  highMax: 100,
  /** gzip of all emitted JS. */
  jsGzip: 600 * 1024,
  shardsGlb: 3 * 1024 * 1024,
  shardsLowGlb: 1024 * 1024,
}

if (PERF) test.use({ launchOptions: { args: METAL } })

test.setTimeout(240_000)

type FrameStats = { frames: number; p50: number; p95: number; max: number; long: [number, number][] }

/** The first scroll of the page: 4 s from the top to the end, one step per frame. */
async function firstScroll(page: Page): Promise<FrameStats> {
  return page.evaluate(
    () =>
      new Promise<FrameStats>(done => {
        const end = document.documentElement.scrollHeight - innerHeight
        const deltas: number[] = []
        const long: [number, number][] = []
        let last = performance.now()
        const t0 = last
        const step = () => {
          const now = performance.now()
          const dt = now - last
          last = now
          if (deltas.length > 0 || dt < 1000) deltas.push(dt)
          if (dt > 50) long.push([Math.round(dt), Math.round(window.scrollY)])
          const k = Math.min(1, (now - t0) / 4000)
          window.scrollTo(0, k * end)
          if (k < 1) requestAnimationFrame(step)
          else {
            // the first delta spans the evaluate's own start, not a frame
            const d = deltas.slice(1).sort((a, b) => a - b)
            const at = (p: number) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * p))] * 10) / 10
            done({ frames: d.length, p50: at(0.5), p95: at(0.95), max: Math.round(d[d.length - 1] * 10) / 10, long })
          }
        }
        requestAnimationFrame(step)
      }),
  )
}

/** The renderer drawing the page's own canvas (no probe context: see useQualityTier.ts). */
const renderer = (page: Page) =>
  page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'none'
  })

function record(entry: Record<string, unknown>) {
  const file = 'e2e/shots/t12-perf.json'
  mkdirSync('e2e/shots', { recursive: true })
  let all: Record<string, unknown>[] = []
  try {
    all = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    // first entry
  }
  all.push({ at: new Date().toISOString(), ...entry })
  writeFileSync(file, JSON.stringify(all, null, 2))
  console.log(JSON.stringify(entry))
}

for (const tier of ['high', 'low'] as const) {
  test(`first scroll frame times, ${tier} tier`, async ({ page }, info) => {
    test.skip(!PERF, 'frame times run with PERF=1 (see the header)')
    test.skip(info.project.name !== 'desktop', 'measured at 1440x900')
    await page.goto(`/?tier=${tier}`)
    await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
    await page.mouse.move(720, 450)
    await page.waitForTimeout(2500)
    const cdp = await page.context().newCDPSession(page)
    if (tier === 'low') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const stats = await firstScroll(page)
    if (tier === 'low') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const gpu = await renderer(page)
    const real = !/swiftshader|llvmpipe|software/i.test(gpu)
    record({ test: `first scroll, ${tier}`, cpuThrottle: tier === 'low' ? 4 : 1, renderer: gpu, realGpu: real, ...stats })
    test.info().annotations.push({ type: 'frames', description: `${gpu}: ${JSON.stringify(stats)}` })
    if (!real) return
    if (tier === 'high') {
      expect(stats.p95).toBeLessThanOrEqual(BUDGET.highP95)
      expect(stats.max, `long frames ${JSON.stringify(stats.long)}`).toBeLessThanOrEqual(BUDGET.highMax)
    } else expect(stats.p95).toBeLessThanOrEqual(BUDGET.lowP95)
  })
}

/** Frame times over `ms` of the page doing whatever it is doing. */
async function holdFrames(page: Page, ms: number): Promise<FrameStats> {
  return page.evaluate(
    duration =>
      new Promise<FrameStats>(done => {
        const deltas: number[] = []
        const long: [number, number][] = []
        let last = performance.now()
        const t0 = last
        const step = () => {
          const now = performance.now()
          const dt = now - last
          last = now
          deltas.push(dt)
          if (dt > 50) long.push([Math.round(dt), Math.round(now - t0)])
          if (now - t0 < duration) requestAnimationFrame(step)
          else {
            const d = deltas.slice(1).sort((a, b) => a - b)
            const at = (p: number) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * p))] * 10) / 10
            done({ frames: d.length, p50: at(0.5), p95: at(0.95), max: Math.round(d[d.length - 1] * 10) / 10, long })
          }
        }
        requestAnimationFrame(step)
      }),
    ms,
  )
}

for (const tier of ['high', 'low'] as const) {
  test(`frame times with a tile cracked and held, ${tier} tier`, async ({ page }, info) => {
    test.skip(!PERF, 'frame times run with PERF=1 (see the header)')
    test.skip(info.project.name !== 'desktop', 'measured at 1440x900')
    await page.goto(`/?tier=${tier}`)
    await page.waitForFunction(() => (window as { __glassTiles?: { ready: boolean } }).__glassTiles?.ready === true, undefined, {
      timeout: 90_000,
    })
    const box = (await page.locator('[data-icon=cmu]').boundingBox())!
    await page.mouse.move(box.x - 20, box.y + box.height / 2)
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps: 4 })
    await page.waitForFunction(() => (window as { __tileCrack?: { state: string } }).__tileCrack?.state === 'held')
    const cdp = await page.context().newCDPSession(page)
    if (tier === 'low') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    // the pointer keeps moving over the tile: the tilt and the press are worked out every frame
    const moving = (async () => {
      for (let i = 0; i < 30; i++) await page.mouse.move(box.x + box.width * (0.3 + (i % 10) * 0.04), box.y + box.height * 0.5)
    })()
    const stats = await holdFrames(page, 3000)
    await moving
    if (tier === 'low') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const gpu = await renderer(page)
    const real = !/swiftshader|llvmpipe|software/i.test(gpu)
    record({ test: `cracked and held, ${tier}`, cpuThrottle: tier === 'low' ? 4 : 1, renderer: gpu, realGpu: real, ...stats })
    if (!real) return
    expect(stats.p95).toBeLessThanOrEqual(tier === 'high' ? BUDGET.highP95 : BUDGET.lowP95)
  })
}

/**
 * The Descent background's cost at the bottom of the page: frame times with the layer
 * and with it hidden (`?descent=0`), the loop kept running (`?loop=always`) and the
 * frame rate uncapped, so a frame's cost shows instead of the display's refresh. Uncapping
 * takes launch flags of its own, so this test launches its own browser.
 */
test('frame times with and without the Descent background, high tier', async ({ playwright, headless, baseURL }, info) => {
  test.skip(!PERF, 'frame times run with PERF=1 (see the header)')
  test.skip(info.project.name !== 'desktop', 'measured at 1440x900')
  const browser = await playwright.chromium.launch({
    headless,
    args: [...METAL, '--disable-gpu-vsync', '--disable-frame-rate-limit'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, baseURL })
    const results: Record<string, FrameStats> = {}
    // alternated, so a warming or throttling GPU is not all on one side; the best round of
    // each side is compared, as the M1 now and then runs a whole round at about half speed
    const rounds = [0, 1, 2]
    for (const round of rounds) {
      for (const [label, query] of [
        ['with', '?tier=high&loop=always'],
        ['without', '?tier=high&loop=always&descent=0'],
      ] as const) {
        await page.goto('/' + query)
        await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 90_000 })
        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
        await page.waitForFunction(() => (window as { __explodeShown?: number }).__explodeShown === 1, undefined, { timeout: 30_000 })
        await page.waitForTimeout(1500)
        results[`${label}${round}`] = await holdFrames(page, 3000)
      }
    }
    const gpu = await renderer(page)
    const real = !/swiftshader|llvmpipe|software/i.test(gpu)
    const best = (key: 'p50' | 'p95', label: string) => Math.min(...rounds.map(r => results[`${label}${r}`][key]))
    const round1 = (v: number) => Math.round(v * 10) / 10
    const added = { p50: round1(best('p50', 'with') - best('p50', 'without')), p95: round1(best('p95', 'with') - best('p95', 'without')) }
    record({ test: 'bottom, Descent on vs off, high', renderer: gpu, realGpu: real, results, added })
    if (!real) return
    // about 2 ms is the design's budget; 3 leaves room for noise between runs
    expect(added.p95).toBeLessThanOrEqual(3)
  } finally {
    await browser.close()
  }
})

test('bundle and model sizes', async () => {
  test.skip(test.info().project.name !== 'desktop', 'one project is enough')
  // a fresh production build, so the number is never a stale dist/
  const out = mkdtempSync(join(tmpdir(), 'site-build-'))
  try {
    execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { stdio: 'pipe' })
    const js = readdirSync(join(out, 'assets')).filter(f => f.endsWith('.js'))
    expect(js.length).toBeGreaterThan(0)
    const gzip = gzipSync(Buffer.concat(js.map(f => readFileSync(join(out, 'assets', f))))).length
    const glb = (name: string) => statSync(join('public/models', name)).size
    const sizes = { jsGzip: gzip, shardsGlb: glb('shards.glb'), shardsLowGlb: glb('shards-low.glb') }
    record({ test: 'sizes', ...sizes })
    expect(sizes.jsGzip).toBeLessThanOrEqual(BUDGET.jsGzip)
    expect(sizes.shardsGlb).toBeLessThan(BUDGET.shardsGlb)
    expect(sizes.shardsLowGlb).toBeLessThan(BUDGET.shardsLowGlb)
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
})

test('no request leaves the site', async ({ page }) => {
  const hosts = new Set<string>()
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.protocol === 'data:' || url.protocol === 'blob:') return
    hosts.add(url.hostname)
  })
  await page.goto('/')
  await page.waitForFunction(() => window.__ready === true || window.__store?.getState().tier === 'none', undefined, {
    timeout: 90_000,
  })
  // the whole page: every panel shown, the footer and its globe
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(1500)
  await page.goto('/?tier=none')
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(1000)
  expect([...hosts]).toEqual(['localhost'])
})
