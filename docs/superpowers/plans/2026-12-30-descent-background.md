# Descent Background Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faint, slowly shifting contour lines with one point descending to a low spot, drawn behind the sections once the glass has cleared.

**Architecture:** The terrain and the point's motion are pure TypeScript in `src/scene/descent.ts`, unit-tested. A full-screen quad in the existing R3F canvas (`src/scene/DescentBackground.tsx`) draws the same terrain in a fragment shader, plus the point and its trail. `GlassScene` mounts it and, once the glass has cleared, keeps the canvas on `demand` but invalidates it at about 30 fps while the tab is visible.

**Tech Stack:** three 0.187, @react-three/fiber 9, zustand, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-descent-background-design.md`

**Execution notes (Alec's standing rulings):** no per-task reviews; one Opus review of the whole branch at the end. No full Playwright suite at the end; each task runs only its own specs. Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on branch `descent-background`; never merge or push without Alec's OK.

## Global Constraints

- Shown only once the glass has cleared: opacity 0 for explosion progress `<= 0.85`, rising to 1 at 1, and falling again on the way back up. Driven by `explodeShown.value`, not `store.explode`.
- Line colour about `rgba(190,220,210,0.12)` before tone mapping. Trail about 2 s. All motion slow.
- The point restarts once it has been still about 2.5 s or leaves the screen; terrain change is a crossfade of about 3 s, never a jump.
- Idle redraw about 30 fps once cleared; none while `document.hidden`.
- GPU cost no more than about 2 ms a frame on the M1 at the bottom of the page; nothing added in the hero or during the explosion (the layer is not drawn while its opacity is 0).
- Wide screens: wells and start points in the margins either side of the 960 px section column (`width: min(960px, 100% - 24px)` in `src/index.css`). Phones (no margin wider than 120 px): anywhere.
- Reduced motion and tier `none`: nothing behind the sections changes. Low tier gets the background.
- The point stays dim enough that the high tier's Bloom does not halo it.
- No text, numbers, axes or labels.

## Review Focus

1. Window resize while cleared: wells must be re-picked for the new margins and the frame redrawn, not stretched.
2. Scrolling back up mid-crossfade: the layer fades out and never draws a half-changed terrain on top of the hero.
3. Tab hidden then shown: the 30 fps timer stops and resumes, and the point doesn't jump by the hidden time (clamp `delta`).
4. A start point that is already in a well (gradient ~0): it must count as settled and restart, not freeze forever.
5. The low tier has no Effects chain, so no tone mapping pass from postprocessing: the lines must still read at the same strength (the renderer's own ACES tone mapping applies there).

---

### Task 1: Terrain and descent logic (Sonnet)

**Files:**
- Create: `src/scene/descent.ts`
- Test: `tests/scene/descent.test.ts`

**Interfaces:**
- Consumes: `seededRandom(seed: number): () => number` from `src/scene/random.ts`.
- Produces (all in screen-normalised units: x and y in `[0,1]`, y down, aspect handled by `aspect = width / height`):
  - `interface Well { x: number; y: number; depth: number; radius: number }` (a bump is a well with negative depth)
  - `interface Terrain { wells: Well[] }`
  - `const WELL_COUNT = 6`, `const BUMP_COUNT = 2` (packed into a uniform array of length 8)
  - `function descentFade(shown: number): number` — 0 at `<= 0.85`, 1 at `>= 1`, smoothstep between.
  - `function sideMargin(viewportWidth: number): number` — the px width of each margin beside the 960 px column, i.e. `(viewportWidth - min(960, viewportWidth - 24)) / 2`.
  - `function pickTerrain(rand: () => number, viewport: { width: number; height: number }): Terrain`
  - `function pickStart(rand: () => number, viewport: { width: number; height: number }, terrain: Terrain): { x: number; y: number }`
  - `function height(terrain: Terrain, x: number, y: number, aspect: number): number` — sum of Gaussian wells: `-depth * exp(-d² / radius²)`, `d` measured with x scaled by `aspect`.
  - `function gradient(terrain: Terrain, x: number, y: number, aspect: number): [number, number]` — analytic.
  - `function blendTerrain(a: Terrain, b: Terrain, t: number): Terrain` — per-well lerp, used by both shader uniforms and the point during the 3 s crossfade.
  - `function stepPoint(p: { x: number; y: number }, terrain: Terrain, aspect: number, dt: number): { x: number; y: number; moved: number }` — moves at a fixed slow speed along `-gradient` (direction normalised, speed scaled down as the gradient falls so it eases into the minimum); `moved` is distance travelled.
  - `const SETTLE_SECONDS = 2.5`, `const CROSSFADE_SECONDS = 3`, `const TRAIL_SECONDS = 2`

- [ ] **Step 1: Write the failing tests** in `tests/scene/descent.test.ts`:
  - `descentFade`: `descentFade(0) === 0`, `descentFade(0.85) === 0`, `descentFade(1) === 1`, strictly increasing at 0.9 < 0.95.
  - `gradient` matches a central finite difference of `height` within 1e-4 at five random points.
  - "the point always ends at a low spot": for seeds 1..20 at 1440x900 and 390x844, `pickTerrain` + `pickStart`, then `stepPoint` with `dt = 1/30` for 60 simulated seconds; final `|gradient| < 1e-3` and `height` at the end lower than at the start.
  - "wells keep to the margins on wide screens": at 1440x900, every well with `depth > 0` and every start point has `x * 1440 < sideMargin(1440)` or `x * 1440 > 1440 - sideMargin(1440)`.
  - "phones use the whole width": at 390x844, over 20 seeds at least one well has `0.3 < x < 0.7`.
  - `blendTerrain(a, b, 0)` deep-equals `a`, `(…, 1)` deep-equals `b`.
  - A start placed exactly on a well centre: `stepPoint(...).moved < 1e-6` (it reports settled rather than throwing or returning NaN).
- [ ] **Step 2:** Run `npx vitest run tests/scene/descent.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `src/scene/descent.ts` to the interfaces above. Bumps get small negative depth and sit anywhere; wells on wide screens sample x inside the margins (left or right chosen at random), y in `[0.1, 0.9]`.
- [ ] **Step 4:** Run `npx vitest run tests/scene/descent.test.ts && npx tsc -b && npx oxlint`. Expected: PASS, no type or lint errors.
- [ ] **Step 5:** Commit: `feat: terrain and descent logic for the section background`.

### Task 2: Draw it in the canvas (Opus)

**Files:**
- Create: `src/scene/DescentBackground.tsx`
- Modify: `src/scene/GlassScene.tsx` (mount inside `<Canvas>` before `<GlassCapture>`; the idle redraw; DEV hook)
- Test: `e2e/descent.spec.ts`

**Interfaces:**
- Consumes: everything in Task 1; `explodeShown` from `src/scene/explodeShown.ts`; `useStore` (`tier`, `reducedMotion`, `explode`); `openHero(page, query)` from `e2e/helpers.ts`.
- Produces: `export function DescentBackground(): JSX.Element | null`; DEV-only queries `?descentSeed=N` (first seed) and `?descent=0` (hide the layer, for the cost check); DEV hook `window.__descent?: { opacity: number; point: [number, number]; frames: number; restarts: number }`, updated each drawn frame (`frames` counts frames the layer actually drew).

- [ ] **Step 1: Write the failing spec** `e2e/descent.spec.ts` (desktop and mobile projects):
  - "nothing is drawn before the glass clears": `openHero(page)`, scroll to the point where `window.__explodeShown` is about 0.6, wait 500 ms; `__descent.opacity === 0` and `__descent.frames` does not increase over 500 ms.
  - "the fade follows the explosion": scroll to the bottom, wait for `__frameloop === 'demand'`; `__descent.opacity` reaches 1. Scroll back to the top; opacity returns to 0.
  - "the idle redraw runs at about 30 fps": at the bottom, frames counted over 2 s are between 40 and 75.
  - "it stops when the tab is hidden": override `document.hidden`/`visibilityState` to hidden and dispatch `visibilitychange`; frames do not increase over 1 s; restore and they resume.
  - "the point descends": open with the DEV-only query `?descentSeed=7` (fixes the first terrain's seed), scroll to the bottom, wait 3 s; the point has moved and stays inside the viewport.
  - "reduced motion keeps the sections plain": `page.emulateMedia({ reducedMotion: 'reduce' })`, open, scroll to the bottom; `__descent` is undefined or its opacity is 0, and the canvas is hero-only (`.glass-scene--in-hero`).
  - "no 3D keeps the sections plain": `openHero(page, '?tier=none')`; no `__descent`.
  - A screenshot at the bottom to `e2e/shots/descent-bottom-desktop.png` / `-mobile.png`, and one with section panels hidden (`.sections { visibility: hidden }` injected) to `descent-bare-desktop.png`.
- [ ] **Step 2:** Run `npx playwright test e2e/descent.spec.ts`. Expected: FAIL, `__descent` undefined.
- [ ] **Step 3: Implement `DescentBackground`.** A plane filling the camera's view at a depth behind every shard, `depthTest` and `depthWrite` off, `renderOrder` below everything, transparent, `visible = false` whenever `descentFade(explodeShown.value) === 0` so it costs nothing in the hero. Fragment shader: the same Gaussian-well height as `height()` (uniform array of 8 vec4 `x, y, depth, radius`, already blended on the CPU with `blendTerrain` each frame), contour lines via `fract(h / spacing)` with `fwidth` antialiasing so width holds at any pixel ratio, colour `vec3(190,220,210)/255` at alpha 0.12 times the fade. The point and trail: a ring buffer of positions over `TRAIL_SECONDS` passed as a uniform array (or a small `THREE.Points`/line), the head kept below the Bloom luminance threshold in `src/scene/Effects.tsx`; read that threshold and stay under it. Restart when the point has moved less than a small epsilon for `SETTLE_SECONDS` or leaves `[0,1]²`: pick a new terrain and start with a fresh seed and crossfade over `CROSSFADE_SECONDS`. Clamp `delta` to 0.1 s. On resize re-pick for the new viewport. Do not render it when `tier === 'none'` or `reducedMotion`.
- [ ] **Step 4: Implement the idle redraw in `GlassScene`.** Keep `frameloop` as today. When `frameloop === 'demand'` and not reduced motion, run a 33 ms timer (inside the Canvas, via `useThree(s => s.invalidate)`) that calls `invalidate()` only while `!document.hidden`; clear it on `visibilitychange` to hidden and on unmount. Nothing changes while the explosion is running (`'always'` already draws).
- [ ] **Step 5:** Run `npx playwright test e2e/descent.spec.ts e2e/tiers.spec.ts e2e/fallback.spec.ts`, then `npx vitest run && npx tsc -b && npx oxlint && npm run build`. Expected: all pass.
- [ ] **Step 6: Cost check.** Run `npx playwright test e2e/perf.spec.ts --headed` with a real GPU if available, and add one measurement at the bottom of the page (p95 frame time with the background vs `?descent=0`, a DEV-only switch that hides the layer). Report numbers; target no more than about 2 ms added, and hero and scroll numbers unchanged.
- [ ] **Step 7:** Look at the three screenshots: lines faint, no halo on the point, no text. Commit: `feat: Descent contour background behind the sections`.
