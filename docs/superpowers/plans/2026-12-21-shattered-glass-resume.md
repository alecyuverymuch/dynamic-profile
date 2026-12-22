# Shattered-Glass Interactive Resume Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Alec Yu's resume as a static site: a real-time 3D pane of broken glass hero with five institution icons, a scroll-driven explosion into HTML resume sections, and a footer with socials, contact and a spinning ASCII globe.

**Architecture:** One fixed full-viewport React Three Fiber canvas draws the glass behind real HTML. Shard geometry is fractured offline in headless Blender and shipped as a GLB; the runtime only applies materials and per-frame transforms. Resume content lives in one typed data file and every section renders from it. Pure logic (explode math, hero layout, tier detection, globe frames) is separated from React so it is unit-tested; visual work is checked by Playwright screenshots against a written checklist and then by Alec.

**Tech Stack:** Vite, React, TypeScript, three, @react-three/fiber, drei, @react-three/postprocessing, GSAP ScrollTrigger, motion, zustand, Blender 5.3.1 (Python), vitest, @testing-library/react, @playwright/test.

**Spec:** `docs/superpowers/specs/2026-12-21-shattered-glass-resume-design.md`. Look prototype (throwaway, take numbers only): `.superpowers/brainstorm/99591-1797916602/content/mirror-glass-spike-v5.html`. Content source: `../career-ops/cv.md`, `../career-ops/config/profile.yml`. All paths below are relative to `/Users/alecyu/Documents/Job-Hunt/personal-site/`.

## Global Constraints

- **Model tier rule:** every task carries a `Model tier` line; 3D effects and rendering work is `most-capable`, simple work (scaffolding, populating cards from data, static sections) is `cost-effective`.
- Static site, hostable anywhere. No blog, CMS, contact form, analytics, backend. No runtime requests to third-party hosts (self-host fonts; no Draco CDN decoder).
- Project root is `personal-site/` (not yet a git repo). `.superpowers/`, `node_modules/`, `dist/` are gitignored.
- Content source of truth is `../career-ops/cv.md`; client names are confidential and are not in `cv.md`; never add any. Reorder and reframe, never invent.
- No GitHub link or URL anywhere: not in the data, the DOM, or the site's own files.
- Phone and email are plain `tel:` and `mailto:` links, taken from the `Phone` and `Email` lines of `cv.md` (tests read them from that file; no contact literals are hard-coded in tests). Resume PDF is `../career-ops/output/cv-alec-yu-general.pdf` (the model-agnostic one), served at `/resume/alec-yu-resume.pdf`.
- Content must not read as a "Claude resume": vendor tools are named as facts, side by side (OpenAI and Anthropic models, LangGraph, MCP, NVIDIA Omniverse), never as headline or framing. Omniverse gets normal weight. "Claude Certified Architect" is listed plainly with the other certifications.
- Anti-goals: no flat or "geometric" vector-looking glass; no default glassmorphism (purple-blue gradients, neon glow, frosted cards); icons never float or drift (even ring); no effect that hurts resume text legibility.
- Fixed fracture pattern, never random per visit. Resume text is real HTML: selectable, searchable, accessible with the 3D off.
- Usable on phones and under `prefers-reduced-motion` (no idle drift, no fly-apart, sections fade in, globe holds still).
- Commit messages end with a separate line `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` (use two `-m` flags).
- A visual task is not closed until Alec (the owner) has looked at the screenshots and approved. Where the spec leaves a choice to the builder, the task says so and names the constraint to satisfy.
- Prototype numbers reused throughout (call them **P5**): camera fov 35 at `[0,0,120]`, near 1, far 500; ACES tone mapping exposure 1.05; scene background `#030404`; backing plane 400x400 at z=-3, `#0b0e0f`, metalness 1, roughness 0.32; face glass `{color #fff, roughness 0.9 with grime roughnessMap, transmission 1, ior 1.52, thickness 3.5, attenuationColor #bfe6d6, attenuationDistance 9, specularIntensity 1, envMapIntensity 1.6}`; edge glass `{color #e9fff6, roughness 0.28, transmission 0.55, ior 1.52, thickness 1, emissive #8fb3a6 @ 0.22, envMapIntensity 3}`; bloom strength 0.28, radius 0.4, threshold 0.92; point lights `#9fd3d6` intensity 1500 at `[-40,30,60]` and `#ffffff` 600 at `[50,-20,50]` (decay 2); tilt `rotation.y = x*0.22`, `rotation.x = y*0.16`, pointer lerp 0.06, idle drift `sin(t*.25)*.03` / `cos(t*.2)*.02`; light follows pointer (`x = -40 + px*60`, `y = 30 - py*40`).

## Review Focus

1. **GLB fails to load or the WebGL context is lost** (not only "WebGL unavailable"): the hero falls back to the still image, the DOM resume stays intact and usable, no uncaught error. Test in Task 4.
2. **Window resize or a very narrow viewport (320 to 768 px wide):** no icon tile overlaps the name and every tile stays inside the viewport. Test in Task 5.
3. **Reload or deep link mid-page (`#section-cmu`, or reload at 60% scroll):** `explode` matches the restored scroll position, so no glass is drawn over text. Test in Task 7.
4. **Keyboard-only use:** the five icons and engagement shards are reachable by Tab, focus shows the same hover border, Enter scrolls and moves focus to the section heading, shards toggle by keyboard. Tests in Tasks 5 and 8.
5. **Touch devices with no hover:** a tap on an icon navigates immediately and leaves no stuck hover border. Test in Task 6.

(Reduced motion and no-WebGL are named in the spec and are tested in Tasks 4 and 7.)

---

## File Structure

```
package.json, vite.config.ts, tsconfig*.json, playwright.config.ts, index.html, .gitignore
src/main.tsx, src/App.tsx, src/index.css
src/content/{types.ts,resume.ts}
src/state/store.ts
src/scene/{GlassScene,Shards,glassMaterial,Backing,NameType,Lighting,Effects,IconRing,HoverShards}.tsx
src/scene/{explode.ts,layout.ts,useQualityTier.ts,hoverPlacement.ts}
src/scroll/{useScrollTimeline.ts,scrollToSection.ts}
src/sections/{Hero,InstitutionSection,EngagementShard,Extras,Footer,AsciiGlobe}.tsx, src/sections/globe/renderGlobe.ts
src/ui/{GlassPanel,DownloadButton}.tsx
tools/fracture/{fracture.py,shards.blend,preview.png}
public/models/{shards.glb,shards-low.glb}, public/{hero-fallback.jpg,logos/<id>.svg,resume/alec-yu-resume.pdf}
tests/{content,state,fracture,scene,scroll,sections,ui}/*.test.ts(x)   e2e/*.spec.ts, e2e/helpers.ts
```

---

### Task 1: Scaffold, tooling, store, content data and types
**Model tier:** cost-effective

**Files:**
- Create: everything under "package.json ... .gitignore", `src/main.tsx`, `src/App.tsx` (renders `<h1>Alec Yu</h1>` for now), `src/content/types.ts`, `src/content/resume.ts`, `src/state/store.ts`, `playwright.config.ts`
- Test: `tests/content/resume.test.ts`, `tests/state/store.test.ts`

**Interfaces:**
- Produces (`src/content/types.ts`): `InstitutionId = 'accenture'|'troutwood'|'jci'|'cmu'|'uw'`; `Engagement {id:string; title:string; kind:'client'|'internal'; domain?:string; bullets:string[]}`; `Institution {id; name; kind:'work'|'education'; role; location; dates; bullets:string[]; engagements?:Engagement[]; logo:string}`; `SkillGroup {label:string; items:string[]}`; `Certification {name:string; issuer:string; dates:string}`; `Project {title:string; context:string; dates:string; description:string}`; `Post {title:string; url:string}`; `Contact {phone; email; linkedin; medium; resumePdf}`.
- Produces (`src/content/resume.ts`): `institutions: Institution[]` (order accenture, troutwood, jci, cmu, uw), `skills: SkillGroup[]`, `certifications`, `projects`, `posts`, `contact`, `summary: string`.
- Produces (`src/state/store.ts`): `useStore` with `explode:number`, `hoveredId:InstitutionId|null`, `pointer:{x:number;y:number}` (x right-positive, y down-positive, both -1..1, matching P5), `tier:'high'|'low'|'none'`, `reducedMotion:boolean`; setters `setExplode(n)` (clamps 0..1), `setHovered(id|null)`, `setPointer(x,y)` (clamps), `setTier`, `setReducedMotion`.

- [ ] **Step 1: Scaffold.** In `personal-site/` run `npm create vite@latest . -- --template react-ts` (keep existing `.superpowers/` and `docs/`), then `npm i three @react-three/fiber @react-three/drei @react-three/postprocessing gsap motion zustand`, `npm i -D vitest jsdom @testing-library/react @testing-library/jest-dom @playwright/test @types/three`, `npx playwright install chromium`. Add npm scripts `test` (`vitest run`), `test:e2e` (`playwright test`), `typecheck` (`tsc -b`), `fracture` (Task 2). Configure vitest `environment: 'jsdom'` with `include: ['tests/**/*.test.{ts,tsx}']`.
- [ ] **Step 2: Playwright config** in `playwright.config.ts`: `webServer: {command:'npm run dev -- --port 5173', url:'http://localhost:5173', reuseExistingServer:true}`; project `desktop` (1440x900, chromium launch args `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` so WebGL2 works headless); project `mobile` (Pixel 7 device, `hasTouch`).
- [ ] **Step 3: git.** `git init`; `.gitignore` containing `node_modules/`, `dist/`, `.superpowers/`, `e2e/shots/`, `test-results/`, `playwright-report/`. First commit includes `docs/`.
- [ ] **Step 4: Write failing tests.**

```ts
// tests/content/resume.test.ts
import * as data from '../../src/content/resume'
const cv = readFileSync('../career-ops/cv.md', 'utf8')
const cvLine = (label: string) => cv.match(new RegExp(`\\*\\*${label}:\\*\\*\\s*(.+)`))![1].trim()
it('orders institutions', () => expect(data.institutions.map(i => i.id)).toEqual(['accenture','troutwood','jci','cmu','uw']))
it('accenture has 10 engagements with unique ids', () => { const e = data.institutions[0].engagements!; expect(e).toHaveLength(10); expect(new Set(e.map(x => x.id)).size).toBe(10) })
it('omniverse engagement is as detailed as its peers', () => { const e = data.institutions[0].engagements!.find(x => /omniverse/i.test(x.title))!; expect(e.bullets.length).toBeGreaterThanOrEqual(3) })
it('contains no GitHub URL or mention', () => expect(JSON.stringify(data)).not.toMatch(/github/i))
it('contact matches cv.md', () => { expect(data.contact.phone).toBe(cvLine('Phone')); expect(data.contact.email).toBe(cvLine('Email')) })
it('is not Claude-centric in headline positions', () => { const lead = [data.summary, data.skills[0].items[0], data.skills[0].items[1], ...data.institutions.map(i => i.bullets[0])]; lead.forEach(s => expect(s).not.toMatch(/claude|anthropic/i)) })
it('lists the certification plainly', () => expect(data.certifications.some(c => /Claude Certified Architect/.test(c.name))).toBe(true))
// tests/state/store.test.ts: setExplode(2) -> 1, setExplode(-1) -> 0; setPointer(5,-5) -> {x:1,y:-1}; setHovered('cmu') then null.
```

- [ ] **Step 5: Run to fail.** `npx vitest run` → FAIL, modules not found.
- [ ] **Step 6: Implement** the types, `store.ts`, and `resume.ts` populated from `cv.md`. Rules: copy dates, roles, locations verbatim ("Remote (US)", "Feb 2023 - Present"); `summary` is the `profile.yml` `narrative.headline`; the 10 Accenture engagements keep `cv.md` order with ids `credit-application`, `underwriting`, `invoice-to-pay`, `jumpstarter`, `ciso-agent`, `mortgage`, `contracts`, `ontology`, `auto-knowledge-center`, `omniverse-twin` and the `client`/`internal` kind from the heading; Accenture's own bullets are reordered so the cross-vendor stack line precedes "Built with the Claude Agent SDK and MCP" (both stay); `skills[0]` ("AI / LLM") is reordered to lead with agentic systems, evals, guardrails, context engineering; CMU and UW bullets carry the coursework line; `logo` is `/logos/<id>.svg`; `posts` are the three Medium posts; `projects` are Proof-of-Stake study (context CMU) and Squirelfeed (context gBeta). `contact` takes phone and email from the `cv.md` header, LinkedIn and Medium as full https URLs. Do not copy the cv.md GitHub line.
- [ ] **Step 7: Verify.** `npx vitest run` → all PASS; `npm run typecheck` → no errors; `npm run build` → succeeds.
- [ ] **Step 8: Commit.** `git add -A && git commit -m "chore: scaffold app, store and typed resume data" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"`

---

### Task 2: Blender fracture script and GLB export
**Model tier:** most-capable

**Files:**
- Create: `tools/fracture/fracture.py`, `tools/fracture/shards.blend`, `tools/fracture/preview.png`, `public/models/shards.glb`, `public/models/shards-low.glb`, `tests/fracture/glb.ts` (helper that parses the GLB JSON chunk with no dependency)
- Modify: `package.json` (`fracture` script runs high then `-- --low`)
- Test: `tests/fracture/shards.test.ts` (`// @vitest-environment node`)

**Interfaces:**
- Produces: GLB with one mesh node per shard named `shard_###` (zero-padded, from 000), each with two primitives using materials named `glass_face` (front and back) and `glass_edge` (fracture sides). Impact point at world origin; the pane lies in the glTF XY plane facing +Z, thickness along Z. Each node's translation is the shard's centroid with the per-shard tilt and lift baked into node rotation/translation (these are the `rest` transforms Task 7 consumes). Mesh UVs are planar XY so a grime roughness map tiles across the pane.
- CLI: `/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/fracture/fracture.py [-- --low] [-- --preview]`.

Pattern spec (from P5; port the algorithm as the primary pattern. Cell Fracture makes Voronoi cells, not the approved radial wedges, so it must not set the main pattern; if the add-on is available in Blender 5.3.1, the builder may use it only for secondary detail such as splinters): seeded LCG `seed=29`; N=34 radial cracks, RMAX=120, angular gaps `0.25 + rnd^1.6 * 1.9` normalised to 2π; ring-break table `[r, jitter, probability] = [5,2.5,.85],[11,4,.75],[23,8,.6],[44,14,.5],[72,16,.35]` with per-sector slanted breaks (`slant = ±0.175*base`); first break at `[0.6,0.6]` (splinter core); drop pieces with size < 0.35; drop 16% of pieces with size > 3; per-shard depth `0.5 + rnd*0.5`, bevel scaled by size; per-shard tilt `0.10 + min(size,20)*0.002` rad on x/y, ±0.06 on z; lift `rnd*2.2`; inter-shard gap `min(0.5, size*0.05)`.
Realism additions the spec requires (builder tunes the amounts; constraint is the visual checklist below): crack wander amplitude raised and given a second, higher-frequency octave so cracks are curved, not polylines; fracture side faces subdivided and displaced by noise so they ripple; thickness varies across a shard (back-face vertices offset by a low-frequency gradient). Low mode: skip splinters under size 2.5, keep only the first three ring-break rows, no side-face ripple, bevel segments 1.

- [ ] **Step 1: Write the failing test.**

```ts
const hi = readGlb('public/models/shards.glb'), lo = readGlb('public/models/shards-low.glb')
it('high shard count within range', () => { expect(hi.meshNodes.length).toBeGreaterThanOrEqual(100); expect(hi.meshNodes.length).toBeLessThanOrEqual(260) })
it('low shard count within range', () => { expect(lo.meshNodes.length).toBeGreaterThanOrEqual(40); expect(lo.meshNodes.length).toBeLessThanOrEqual(100) })
it('every mesh is named shard_###', () => [...hi.meshNodes, ...lo.meshNodes].forEach(n => expect(n.name).toMatch(/^shard_\d{3}$/)))
it('each shard has face and edge materials', () => hi.meshNodes.forEach(n => expect([...n.materialNames].sort()).toEqual(['glass_edge','glass_face'])))
it('origin is inside each shard local bounds in XY', () => hi.meshNodes.forEach(n => { expect(n.localMin[0]).toBeLessThanOrEqual(0); expect(n.localMax[0]).toBeGreaterThanOrEqual(0); expect(n.localMin[1]).toBeLessThanOrEqual(0); expect(n.localMax[1]).toBeGreaterThanOrEqual(0) }))
it('pane is in XY with thin Z', () => { expect(hi.worldExtent[0]).toBeGreaterThan(150); expect(hi.worldExtent[2]).toBeLessThan(8) })
it('impact is at origin: a splinter sits within 3 units of origin', () => expect(Math.min(...hi.meshNodes.map(n => Math.hypot(n.translation[0], n.translation[1])))).toBeLessThan(3))
it('size budgets', () => { expect(hi.bytes).toBeLessThan(3_000_000); expect(lo.bytes).toBeLessThan(1_000_000) })
```

- [ ] **Step 2: Run to verify it fails.** `npx vitest run tests/fracture` → FAIL, files missing.
- [ ] **Step 3: Implement `tools/fracture/fracture.py`.** Builder checks `Blender --version` (5.3.1) and the 5.x glTF exporter and Workbench engine API names before writing, since 4.x names differ. Build each shard with `bmesh` from the 2D polygon, extrude, bevel, assign materials by face normal, set origin to centroid, apply tilt and lift as object transforms, save `shards.blend`, export with `export_draco_mesh_compression_enable=False`, `export_yup=True`, apply-modifiers on. `--preview` renders a Workbench top view plus one zoomed side view to `tools/fracture/preview.png`.
- [ ] **Step 4: Wire `npm run fracture`** to run both modes; run it. Expected: `shards.glb`, `shards-low.glb`, `shards.blend`, `preview.png` written, exit 0.
- [ ] **Step 5: Run tests.** `npx vitest run tests/fracture` → PASS. Re-run `npm run fracture` and compare `shasum public/models/*.glb` before and after: identical (fixed pattern). If the exporter embeds a timestamp, compare shard names and vertex counts instead and say so in the commit.
- [ ] **Step 6: Visual acceptance.** Open `tools/fracture/preview.png`. Checklist (all must hold): (a) pieces are long narrow wedges, not rectangles or triangles of equal size; (b) radial crack spacing is uneven; (c) cracks are slightly curved, not ruler-straight; (d) a few slanted, broken cross-breaks cut the wedges, not full concentric rings; (e) dense splinters cluster at the impact; (f) some pieces are missing; (g) in the zoomed view, fracture faces are visibly rippled and thickness is uneven; (h) no two neighbouring pieces coplanar.
- [ ] **Step 7: Ask Alec to approve.** Show `preview.png` and offer to open `tools/fracture/shards.blend`. Do not close the task until he approves or gives changes; parameter changes re-run Steps 4 to 6.
- [ ] **Step 8: Commit** `.py`, `.blend`, `.glb` files, `preview.png`, tests: `feat: fracture pipeline and shard GLBs`.

---

### Task 3: Scene core
**Model tier:** most-capable

**Files:**
- Create: `src/scene/{GlassScene,Shards,glassMaterial,Backing,NameType,Lighting,Effects}.tsx`, `src/scene/layout.ts` (constants only for now), `e2e/helpers.ts`, `e2e/hero.spec.ts`
- Modify: `src/App.tsx`, `src/index.css` (page ground `#07090a`, vignette `radial-gradient(ellipse at 55% 46%, transparent 45%, rgba(0,0,0,.6) 100%)` as a fixed pointer-events-none layer)
- Test: `tests/scene/layout.test.ts` (constants), `e2e/hero.spec.ts`

**Interfaces:**
- Consumes: `useStore` (Task 1); `/models/shards.glb` node names and `glass_face`/`glass_edge` (Task 2).
- Produces: `<GlassScene />` (fixed, `z-index:0`, `pointer-events:none`); `export const CAMERA = {fov:35, z:120}` and `worldSize(viewport:{width:number;height:number}): {width:number;height:number}` in `layout.ts` (world units visible at z=0); `<Shards rest={ShardRest[]} />` where `type ShardRest = {name:string; position:[number,number,number]; rotation:[number,number,number]}` and a `useShardRest(url:string): ShardRest[]` hook; DEV-only `window.__ready:boolean` (true after GLB loaded and first frame drawn), `window.__store` (the zustand store), and `?still=1` (freezes idle drift and grain so screenshots are deterministic). `e2e/helpers.ts`: `openHero(page, query?)` waits on `__ready`.

Details: group offset `x = min(hw*0.3, 24)`, `y = 5` where `hw = tan(17.5deg)*120*aspect` (replaced by `heroLayout` in Task 5); name plane per P5 (canvas texture 2048x1024, "ALEC" at y=290 and "YU" at y=760, heavy weight, plane 96x48 at `[-34,-9,-2.4]`, colour `#b9c2c0`, `alphaTest .5`), using a self-hosted heavy grotesque loaded with `document.fonts.load` before drawing (typeface is the builder's call, refined in Task 12). Environment map: PMREM of a procedural scene per P5 (base `[.012,.016,.018]`; long horizontal strip at `y=.55` amplitude 9; vertical strip at `x=-.6` amplitude 6; soft box toward `[.7,-.35,.6]` amplitude 5 tinted `[.8,.95,1]`; faint `.25` fill from +z). Grime roughness map generated once on a 1024 canvas (2600 specks, 90 curved hairlines) tiled at `repeat .035`. Dust: 900 points, size .22, opacity .55, spread 190x110 at z -2.2 to 2.8. Glass: drei `MeshTransmissionMaterial` with the P5 values mapped to its props; the spec asks for stronger bending of the name than the prototype, so `thickness` and `distortion` start above P5 and are tuned in the checklist. **Constraint:** transmission cost must not scale with shard count: share one material instance and one transmission buffer (drei's `buffer` prop) across all shards; the builder verifies this against the frame budget in Step 6. A shared material cannot carry per-shard opacity, so Task 7 fades by `visible` and scale.

- [ ] **Step 1: Write failing tests.** `tests/scene/layout.test.ts`: `worldSize({width:1280,height:720})` has height within 0.1 of `2*tan(17.5deg)*120` (about 75.6) and width/height equal to the aspect ratio. `e2e/hero.spec.ts`:

```ts
test('hero renders high tier and is stable when still', async ({page}) => {
  await openHero(page, '?still=1'); expect(await page.evaluate(() => window.__store.getState().tier)).toBe('high')
  const a = await page.screenshot(); const b = await page.screenshot(); expect(Buffer.compare(a, b)).toBe(0)
})
test('pointer tilts the pane (reflections slide)', async ({page}) => {
  await openHero(page, '?still=1'); await page.mouse.move(100, 450); await page.waitForTimeout(600); const l = await page.screenshot({path:'e2e/shots/t3-left.png'})
  await page.mouse.move(1340, 450); await page.waitForTimeout(600); const r = await page.screenshot({path:'e2e/shots/t3-right.png'}); expect(Buffer.compare(l, r)).not.toBe(0)
})
test('no console errors', ...) // collects pageerror and console.error, expects []
```

- [ ] **Step 2: Run to fail.** `npx vitest run tests/scene && npx playwright test e2e/hero.spec.ts --project=desktop` → FAIL.
- [ ] **Step 3: Implement** `Lighting.tsx` (env + the two point lights, light 1 follows `store.pointer`), `glassMaterial.tsx` (`useGlassMaterials(tier)` returning `{face, edge}`; only the high-tier branch is built here), `Backing.tsx`, `NameType.tsx`, `Shards.tsx` (renders each node from `useShardRest` with the shared materials, applies rest transforms), `Effects.tsx` (bloom per P5 via `@react-three/postprocessing` plus subtle film grain), `GlassScene.tsx` (Canvas with `dpr={[1,2]}`, P5 camera and tone mapping, tilt group with P5 numbers and pointer lerp, idle drift). A window `pointermove` listener writes `store.pointer`.
- [ ] **Step 4: Run tests** as in Step 2 → PASS.
- [ ] **Step 5: Screenshots.** `npx playwright test e2e/hero.spec.ts --project=desktop` writes `e2e/shots/t3-*.png` at 1440x900.
- [ ] **Step 6: Performance check (starting budget, builder may tighten).** In headed Chrome on the owner's Mac GPU, p95 frame time at 1440x900 high tier is at most 20 ms over 3 s of pointer motion. Record the measured number in the commit message.
- [ ] **Step 7: Visual checklist** against the screenshots: (a) ground near-black with a dark, blurred mirror behind the glass; (b) glass is clear and see-through, read mostly by bright edges, scratches and dust; (c) "ALEC YU" is very large, heavy, low and left, and is visibly bent and offset where it shows through shards versus gaps, more than in the prototype; (d) cracks cut across the letters; (e) glints are sparse and sharp, not a blanket sheen; (f) no purple-blue gradient, no neon glow, no frosted-card look; (g) left and right pointer screenshots show glints in different places; (h) impact sits up and to the right.
- [ ] **Step 8: Ask Alec to approve** the screenshots (`t3-left.png`, `t3-right.png`) and the typeface placeholder. Adjust material values until he approves.
- [ ] **Step 9: Commit:** `feat: glass scene core with transmission, backing, name and post effects`.

---

### Task 4: Quality tiers and fallbacks
**Model tier:** most-capable

**Files:**
- Create: `src/scene/useQualityTier.ts`, `e2e/fallback.spec.ts`
- Modify: `src/scene/glassMaterial.tsx` (low branch), `src/scene/Shards.tsx` (pick GLB by tier, error boundary), `src/scene/Effects.tsx` (high only), `src/scene/GlassScene.tsx`, `src/App.tsx`, `src/index.css`
- Create (asset): `public/hero-fallback.jpg`, script `e2e/make-fallback.spec.ts` run by `npm run shot:fallback`
- Test: `tests/scene/useQualityTier.test.ts`, `e2e/fallback.spec.ts`

**Interfaces:**
- Produces: `type Tier = 'high'|'low'|'none'`; `detectTier(env:{webgl2:boolean; coarsePointer:boolean; width:number; cores:number}): Tier`; `useQualityTier(): Tier` (writes `store.tier` and `store.reducedMotion` once; in DEV honours `?tier=high|low|none`). `<Shards>` calls `store.setTier('none')` if the GLB fails to load or the context is lost.
- Tier thresholds are the builder's call within one constraint: a desktop with fine pointer, at least 1280 px wide and at least 8 cores is `high`. Starting point: `low` when coarse pointer, width < 768, or cores <= 4.
- Low tier: `shards-low.glb`, non-transmissive `MeshPhysicalMaterial` using the P5 edge/face colours, env intensity, roughness map, no `Effects`, `dpr` capped at 1.5. `none`: render `public/hero-fallback.jpg` (`object-fit: cover`) in the hero only, with the five icon tiles in a static row beneath it (Task 5 owns the tiles); the canvas is never mounted. Reduced motion: no idle drift and no fly-apart; the canvas wrapper becomes `position:absolute; height:100vh` so the glass scrolls away with the hero instead of sitting behind the text. Pointer tilt, being user-driven, is kept (a guess; flagged).

- [ ] **Step 1: Failing tests.**

```ts
it('none without webgl2', () => expect(detectTier({webgl2:false, coarsePointer:false, width:1920, cores:10})).toBe('none'))
it('low on coarse pointer', () => expect(detectTier({webgl2:true, coarsePointer:true, width:1920, cores:10})).toBe('low'))
it('low on narrow viewport', () => expect(detectTier({webgl2:true, coarsePointer:false, width:600, cores:10})).toBe('low'))
it('low on few cores', () => expect(detectTier({webgl2:true, coarsePointer:false, width:1920, cores:4})).toBe('low'))
it('high on a normal desktop', () => expect(detectTier({webgl2:true, coarsePointer:false, width:1440, cores:8})).toBe('high'))
```

`e2e/fallback.spec.ts`: (1) init script makes `HTMLCanvasElement.prototype.getContext` return null for `webgl2`/`webgl` → `[data-hero-fallback]` image visible, `tier==='none'`, `#hero` contains no `<canvas>`; (2) `page.route('**/shards.glb', r => r.abort())` → same fallback and no `pageerror`; (3) `?tier=low` → `tier==='low'`, request for `shards-low.glb` made, none for `shards.glb`; (4) `emulateMedia({reducedMotion:'reduce'})` with `?still` absent: two screenshots 1 s apart are byte-equal, `store.reducedMotion` is true.
In every case `document.body.innerText` contains Accenture's first bullet (the resume stays usable; from Task 8 on).

- [ ] **Step 2: Run to fail**, `npx vitest run tests/scene/useQualityTier.test.ts` → FAIL, module missing.
- [ ] **Step 3: Implement** `detectTier`/`useQualityTier`, the low material branch, GLB selection with an error boundary around `<Shards>` and a `webglcontextlost` listener, the `none` render path, and the reduced-motion wrapper.
- [ ] **Step 4: Generate `public/hero-fallback.jpg`** with `npm run shot:fallback` (1920x1080 high tier, `?still=1`, canvas only, JPEG quality 82).
- [ ] **Step 5: Run** `npx vitest run tests/scene && npx playwright test e2e/fallback.spec.ts` → PASS.
- [ ] **Step 6: Visual acceptance.** Screenshots `e2e/shots/t4-{high,low,none}.png` at 1440x900 and `t4-low-mobile.png` on the mobile project. Checklist: (a) low tier shows the same composition (name low-left, impact up-right, wedges) with plainly cheaper glass; (b) low still has no flat vector look; (c) `none` image is the same hero, not a placeholder; (d) the fallback and low screenshots contain no purple-blue gradient or glow.
- [ ] **Step 7: Ask Alec to approve** the low tier look. **Step 8: Commit:** `feat: quality tiers, low glass and no-WebGL fallback`.

---

### Task 5: Hero layout, icon ring, logos, click-to-scroll
**Model tier:** most-capable

**Files:**
- Create: `src/scene/IconRing.tsx`, `src/sections/Hero.tsx`, `src/scroll/scrollToSection.ts`, `public/logos/{accenture,troutwood,jci,cmu,uw}.svg`
- Modify: `src/scene/layout.ts`, `src/scene/GlassScene.tsx`, `src/scene/NameType.tsx` (take position and scale), `src/App.tsx`
- Test: `tests/scene/layout.test.ts`, `tests/content/logos.test.ts`, `tests/scroll/scrollToSection.test.ts`, `e2e/ring.spec.ts`

**Interfaces:**
- Consumes: `worldSize`, `CAMERA` (Task 3); `institutions`, `InstitutionId` (Task 1); `store.hoveredId`.
- Produces: `ringPositions(count:number, radius:number): [number,number][]` (even, first at top, clockwise); `heroLayout(viewport:{width:number;height:number}): {impact:[number,number]; namePos:[number,number]; ringRadius:number; nameScale:number; tileSize:number}` (viewport in CSS pixels, results in world units at z=0; `nameScale` and `tileSize` are additions to the agreed signature); `NAME_INK = {width:number; height:number}` (measured ink box of the name texture at scale 1); `scrollToSection(id:InstitutionId): void` (smooth, targets `#section-<id>`, instant under reduced motion, moves focus to that section's `h2` with `preventScroll`); `<IconRing />`, `<Hero />`.
- **Plan decision:** icon tiles are DOM `<button>` elements in a fixed layer above the canvas, positioned from `heroLayout` converted to pixels, because they must be focusable, upright, crisp, and later dock into panels (Task 9). Each tile: `aria-label="Go to <name>"`, `data-icon="<id>"`, a square dark glass tile (P5: fill `rgba(6,10,10,.78)`, 2px stroke `rgba(200,230,220,.9)`, radius about 10% of the tile) with the logo SVG in `currentColor` (`#eef4f2`). In `none` tier the tiles render as a static row under the fallback image instead. Each button's `onClick` calls `scrollToSection(id)`; `onPointerEnter`/`onFocus` set `store.hoveredId`, `onPointerLeave`/`onBlur` clear it (the border itself is Task 6). Summary line (`summary` from data) sits in `Hero` under the name; where exactly is the builder's call, constraint: it overlaps neither the ring nor the name ink.
- Logos: official SVGs where obtainable; otherwise a clean wordmark or monogram. One colour via `currentColor`, square `viewBox`, under 5 KB each. Alec reviews them.
- Layout for narrow screens is the builder's call; constraint: for every test viewport the tiles do not intersect the name box and stay fully inside the viewport. Spec fixes the desktop composition (name low-left, impact up-right, ring of 5 tiles, P5 `RING = 15`, tile 7 units at 1440x900 as the baseline).

- [ ] **Step 1: Failing tests.**

```ts
it('ring is even, first at top, clockwise', () => { const p = ringPositions(5, 15); expect(p[0][0]).toBeCloseTo(0); expect(p[0][1]).toBeCloseTo(15); expect(p[1][0]).toBeGreaterThan(0); p.forEach(([x,y]) => expect(Math.hypot(x,y)).toBeCloseTo(15)); const gaps = p.map((a,i) => Math.hypot(a[0]-p[(i+1)%5][0], a[1]-p[(i+1)%5][1])); gaps.forEach(g => expect(g).toBeCloseTo(gaps[0])) })
it.each([[1280,720],[1440,900],[1920,1080],[1024,768],[768,1024],[390,844],[320,568]])('no tile touches the name and all stay in view at %ix%i', (w,h) => {
  const L = heroLayout({width:w,height:h}), W = worldSize({width:w,height:h})
  const name = rect(L.namePos, NAME_INK.width*L.nameScale, NAME_INK.height*L.nameScale)
  ringPositions(5, L.ringRadius).forEach(([x,y]) => { const t = rect([L.impact[0]+x, L.impact[1]+y], L.tileSize, L.tileSize); expect(intersects(t, name)).toBe(false); expect(t.minX).toBeGreaterThan(-W.width/2); expect(t.maxX).toBeLessThan(W.width/2); expect(t.minY).toBeGreaterThan(-W.height/2); expect(t.maxY).toBeLessThan(W.height/2) }) })
it('tiles do not overlap each other', ...)
// logos.test.ts: each institution.logo exists under public/, contains currentColor, < 5000 bytes
// scrollToSection.test.ts: calls scrollIntoView on #section-cmu; focuses its h2; unknown id is a no-op (no throw)
```

`e2e/ring.spec.ts`: (1) for each institution, click `[data-icon=<id>]` → `#section-<id>` top within 80 px of viewport top within 2 s (needs Task 8 sections; until then assert `scrollToSection` was called via `window.__lastScroll`, flip to the real assertion in Task 8); (2) keyboard: Tab until `[data-icon=accenture]` is focused, `store.hoveredId==='accenture'`, press Enter, then `document.activeElement` is the Accenture heading; (3) resize loop 1440x900 → 768x1024 → 390x844 → 1920x1080: every tile bounding box is inside the viewport and none intersects the name box (read from `window.__nameBox`, a DEV-only projection of the ink box to pixels).

- [ ] **Step 2: Run to fail. Step 3: Implement** `layout.ts`, `IconRing`, `Hero`, `scrollToSection`, logos; swap Task 3's inline group offset and name placement for `heroLayout`; recompute on resize.
- [ ] **Step 4: Run** `npx vitest run && npx playwright test e2e/ring.spec.ts` → PASS.
- [ ] **Step 5: Visual acceptance.** Screenshots `t5-1280x720.png`, `t5-1440x900.png`, `t5-1920x1080.png`, `t5-390x844.png`. Checklist: (a) five tiles on one even circle around the impact, same size, upright, order Accenture, Troutwood, JCI, CMU, UW clockwise from top; (b) no tile overlaps the name at any size; (c) nothing floats or drifts; (d) logos read as one consistent one-colour set; (e) tiles look like part of the glass scene, not stock UI chips.
- [ ] **Step 6: Ask Alec to approve** composition and logos. **Step 7: Commit:** `feat: hero layout, icon ring and click-to-scroll`.

---

### Task 6: Hover shard border that follows the pointer
**Model tier:** most-capable

**Files:**
- Create: `src/scene/HoverShards.tsx`, `src/scene/hoverPlacement.ts`, `e2e/hover.spec.ts`
- Modify: `src/scene/GlassScene.tsx`, `src/scene/IconRing.tsx` (touch handling)
- Test: `tests/scene/hoverPlacement.test.ts`, `e2e/hover.spec.ts`

**Interfaces:**
- Consumes: `store.hoveredId`, `store.pointer`; `heroLayout`, `ringPositions` (Task 5); shard rest data and materials from `Shards`/`glassMaterial` (Tasks 3, 4).
- Produces: `hoverPlacement(count:number, center:[number,number], radius:number, pointerOffset:[number,number], seed:number): {position:[number,number,number]; rotation:[number,number,number]; scale:number}[]` (pure); `<HoverShards />`.
- **Plan decision (spec leaves 3D vs 2D to the builder):** drawn in the 3D scene so the border uses the same glass materials by construction. It reuses the smallest splinter geometries from `shards.glb`, about 14 pieces placed around the hovered tile's world position.
- Builder's call: formation timing and easing, count, spring. Constraints: forms and dissolves in at most 400 ms; the pieces shift as the pointer moves over the tile (offset proportional to the pointer's displacement from the tile centre, capped at 0.6 of the tile size); under reduced motion the border appears without animation; low tier uses the low GLB's splinters and the non-transmissive material.
- Touch (spec silent): there is no hover. A tap on a tile calls `scrollToSection` immediately; the border may flash on `pointerdown` but `store.hoveredId` is null after `pointerup`/`pointercancel`.

- [ ] **Step 1: Failing tests.**

```ts
it('is deterministic for a seed', () => expect(hoverPlacement(14,[0,0],5,[0,0],3)).toEqual(hoverPlacement(14,[0,0],5,[0,0],3)))
it('surrounds the center', () => { const p = hoverPlacement(14,[10,5],5,[0,0],3); expect(p).toHaveLength(14); p.forEach(s => expect(Math.hypot(s.position[0]-10, s.position[1]-5)).toBeGreaterThan(3.5)) })
it('follows the pointer offset', () => { const a = hoverPlacement(14,[0,0],5,[0,0],3), b = hoverPlacement(14,[0,0],5,[1.5,0],3); expect(mean(b.map(s => s.position[0])) - mean(a.map(s => s.position[0]))).toBeCloseTo(1.5, 0) })
```

`e2e/hover.spec.ts` (all with `?still=1`): hover `[data-icon=accenture]`, wait 500 ms, `hoveredId==='accenture'`, screenshot clip around the tile differs from the unhovered clip; move the pointer 30 px within the tile, wait 500 ms, the clip differs from the first hovered clip; move away, wait 500 ms, the clip equals the unhovered clip byte for byte. **Mobile project:** `page.tap('[data-icon=cmu]')` → `#section-cmu` reached, `hoveredId===null` after the tap, no `pageerror`.

- [ ] **Step 2: Run to fail. Step 3: Implement** `hoverPlacement.ts` then `HoverShards.tsx`; keyboard focus uses the same path as hover (Task 5 sets `hoveredId` on focus). **Step 4: Run** `npx vitest run tests/scene && npx playwright test e2e/hover.spec.ts` → PASS.
- [ ] **Step 5: Visual acceptance.** Screenshots `t6-hover-a.png`, `t6-hover-b.png` (pointer moved). Checklist: (a) border is made of glass shards that match the main glass (same edges, same thickness feel), not a glow or a CSS outline; (b) it surrounds the tile evenly enough to read as a border; (c) shard positions visibly differ between a and b; (d) no neon, no blur halo; (e) the tile's logo stays fully readable.
- [ ] **Step 6: Ask Alec to approve.** **Step 7: Commit:** `feat: hover shard border following the pointer`.

---

### Task 7: Scroll explosion
**Model tier:** most-capable

**Files:**
- Create: `src/scene/explode.ts`, `src/scroll/useScrollTimeline.ts`, `e2e/scroll.spec.ts`
- Modify: `src/scene/Shards.tsx`, `src/scene/Backing.tsx`, `src/scene/GlassScene.tsx` (frameloop), `src/sections/Hero.tsx` (scroll range), `src/App.tsx`, `src/index.css`
- Test: `tests/scene/explode.test.ts`, `e2e/scroll.spec.ts`

**Interfaces:**
- Consumes: `ShardRest` (Task 3), `store.explode`/`setExplode`/`reducedMotion`.
- Produces: `shardTransform(rest:{position:[number,number,number]; rotation:[number,number,number]}, progress:number, seed:number): {position:[number,number,number]; rotation:[number,number,number]; opacity:number}`; `useScrollTimeline(): void` (mount once in `App`).
- Behaviour: progress 0 returns `rest` unchanged, opacity 1; progress 1 puts the shard far along its radial direction and toward the camera with opacity 0 (a shard at the origin uses a seed-derived direction); radial distance is monotonic in between; opacity non-increasing; deterministic per seed. `Shards` passes `seed = index`, and because the shared transmission material cannot carry per-shard opacity it fades by scaling toward 0 over the last 15% and setting `visible=false` at opacity 0. Timings, easing, camera move, spin amounts and the scroll range of `#hero` are the builder's call; constraints: first section's panel is invisible until `explode >= 0.7` and fully visible by `1`; at `explode === 1` no shard is drawn and the canvas switches to `frameloop="demand"` (backing stays as the dark ground behind the panels); text contrast must stay readable throughout.
- `useScrollTimeline`: one `ScrollTrigger.create({trigger:'#hero', start:'top top', end:'bottom top', onUpdate: s => setExplode(s.progress), onRefresh: s => setExplode(s.progress)})`; the `onRefresh` call is what makes reload and deep links correct. Under reduced motion it creates no trigger, sets `explode` to 1 only after the hero scrolls out, and sections fade in via `IntersectionObserver` (opacity transition 200 ms).

- [ ] **Step 1: Failing tests.**

```ts
const rest = { position: [10, -4, 1] as [number,number,number], rotation: [0.05, -0.03, 0.02] as [number,number,number] }
const r = (p: number[]) => Math.hypot(p[0], p[1])
it('progress 0 is rest', () => expect(shardTransform(rest, 0, 7)).toEqual({ ...rest, opacity: 1 }))
it('progress 1 is far, toward camera, invisible', () => { const t = shardTransform(rest, 1, 7); expect(r(t.position)).toBeGreaterThan(5 * r(rest.position)); expect(t.position[2]).toBeGreaterThan(rest.position[2] + 80); expect(t.opacity).toBe(0) })
it('distance is monotonic and opacity non-increasing', () => { let d = -1, o = 2; for (let i = 0; i <= 10; i++) { const t = shardTransform(rest, i/10, 7); expect(r(t.position)).toBeGreaterThanOrEqual(d); expect(t.opacity).toBeLessThanOrEqual(o); d = r(t.position); o = t.opacity } })
it('deterministic per seed, different across seeds', () => { expect(shardTransform(rest, .5, 7)).toEqual(shardTransform(rest, .5, 7)); expect(shardTransform(rest, .5, 7)).not.toEqual(shardTransform(rest, .5, 8)) })
it('origin shard still gets a direction', () => expect(r(shardTransform({position:[0,0,0], rotation:[0,0,0]}, 1, 3).position)).toBeGreaterThan(50))
```

`e2e/scroll.spec.ts`: (a) scroll to 0, 0.5, 1 of hero range; `store.explode` ≈ 0, 0.5, 1 (±0.03); (b) **reload mid-page:** scroll to 60% of the hero, `page.reload()`, wait for `__ready`; `explode` within 0.03 of the value for a fresh load scrolled to the same Y; (c) **deep link:** `goto('/#section-cmu')` → `explode === 1` and no shard visible (`window.__visibleShards === 0`, DEV-only); (d) reduced motion: `explode` never changes while scrolling the hero, sections reach opacity 1 after entering view, no `pageerror`; (e) scrolling back to 0 restores `explode === 0` and the hero is intact.

- [ ] **Step 2: Run to fail. Step 3: Implement** `explode.ts`, then `useScrollTimeline`, then wire `Shards` (displayed value lerps toward `store.explode`, snapping on the first frame so reloads do not replay the animation).
- [ ] **Step 4: Run** `npx vitest run tests/scene/explode.test.ts && npx playwright test e2e/scroll.spec.ts` → PASS.
- [ ] **Step 5: Visual acceptance.** Screenshots at hero progress 0, .25, .5, .75, 1: `t7-p000.png` through `t7-p100.png`. Checklist: (a) shards lift off the backing and fly apart toward the camera, not sideways off-screen; (b) pieces keep their wedge shapes in flight, no popping or flicker; (c) by 1 the glass is clear and the page is the dark ground; (d) no frame shows legible text sitting under thick glass; (e) first sections do not appear until the shards have mostly cleared.
- [ ] **Step 6: Ask Alec to approve** the motion (offer a screen recording via Playwright `video: 'on'`). **Step 7: Commit:** `feat: scroll-driven shard explosion`.

---

### Task 8: Resume sections rendered from data
**Model tier:** cost-effective

**Files:**
- Create: `src/ui/GlassPanel.tsx`, `src/sections/InstitutionSection.tsx`, `src/sections/EngagementShard.tsx`
- Modify: `src/App.tsx`, `src/index.css`
- Test: `tests/ui/GlassPanel.test.tsx`, `tests/sections/InstitutionSection.test.tsx`, `tests/sections/EngagementShard.test.tsx`; flip `e2e/ring.spec.ts` assertion (1) to the real scroll check

**Interfaces:**
- Consumes: `institutions`, types (Task 1); `scrollToSection` focus target (Task 5).
- Produces: `<GlassPanel as? className? children>`; `<InstitutionSection institution={Institution} />` rendering `<section id="section-<id>" aria-labelledby>` with an `h2` (`tabIndex={-1}`), role, location, dates, bullets, an anchor `<span data-dock="<id>">` at the panel's top-left corner (used by Task 9), and for Accenture a grid of `<EngagementShard engagement>`; `<EngagementShard engagement={Engagement} />`.
- Look constraints (spec anti-goals): panel is a dark, mostly opaque surface (text contrast at least 7:1 for body) with a thin bright edge highlight and a slightly clipped corner; no blur-frosted card, no gradient glow. Engagement shard is a `<button aria-expanded aria-controls>` with a polygon `clip-path` derived deterministically from the id, padded so text is never cropped; its bullets live in a `<div id hidden="until-found">` so find-in-page still reaches and expands it (a `beforematch` listener sets expanded). All ten engagement shards have identical size and weight regardless of kind. Panel layout and detail interaction are otherwise the builder's call.

- [ ] **Step 1: Failing tests.**

```ts
it('renders five sections in order with ids', () => { render(<>{institutions.map(i => <InstitutionSection key={i.id} institution={i} />)}</>); expect([...document.querySelectorAll('section')].map(s => s.id)).toEqual(['section-accenture','section-troutwood','section-jci','section-cmu','section-uw']) })
it('puts every bullet in the DOM as text', () => institutions.forEach(i => i.bullets.forEach(b => expect(screen.getAllByText(b, {exact:false}).length).toBeGreaterThan(0))))
it('accenture shows 10 engagement buttons collapsed', () => { const b = within(accentureSection).getAllByRole('button'); expect(b).toHaveLength(10); b.forEach(x => expect(x).toHaveAttribute('aria-expanded','false')) })
it('click and keyboard toggle', async () => { await user.click(btn); expect(btn).toHaveAttribute('aria-expanded','true'); btn.focus(); await user.keyboard('{Enter}'); expect(btn).toHaveAttribute('aria-expanded','false') })
it('collapsed detail stays findable', () => expect(document.getElementById(btn.getAttribute('aria-controls')!)).toHaveAttribute('hidden','until-found'))
it('non-accenture sections have no engagement buttons', ...)
it('each section has a data-dock anchor', ...)
```

- [ ] **Step 2: Run to fail. Step 3: Implement** the three components and base styles. **Step 4: Run** `npx vitest run` → PASS. **Step 5: Screenshot** `e2e/shots/t8-sections.png` (3D on, scrolled to Accenture, and `?tier=none`) and check for no cropped text and readable contrast. **Step 6: Commit:** `feat: resume sections rendered from data`.

---

### Task 9: Icon docking from ring to section panels
**Model tier:** most-capable

**Files:**
- Create: `e2e/dock.spec.ts`
- Modify: `src/scene/IconRing.tsx`, `src/scene/layout.ts` (adds `dockPosition`), `src/scroll/useScrollTimeline.ts`, `src/sections/InstitutionSection.tsx` (dock anchor styling), `src/index.css`
- Test: `tests/scene/dockPosition.test.ts`, `e2e/dock.spec.ts`

**Interfaces:**
- Consumes: ring tile positions (Task 5), `store.explode`, `[data-dock="<id>"]` anchors (Task 8).
- Produces: `dockPosition(ring:{x:number;y:number}, anchor:{x:number;y:number}, t:number): {x:number;y:number}` (pure; t=0 returns `ring`, t=1 returns `anchor`, monotonic distance to anchor).
- How the icons dock is the builder's call (spec). Constraints: exactly one DOM element per institution exists for the whole journey (no duplicate icon visible at once) and keeps its `aria-label`; the target is read live from `getBoundingClientRect()` of the `[data-dock]` anchor so it survives resize; while docked the tile belongs to its panel and scrolls with it; before docking, clicking the tile still works; no tile floats or drifts at any point; after the explosion no tile remains in the ring layer overlapping panel text.

- [ ] **Step 1: Failing tests.** `dockPosition(r,a,0)` equals `r`; `(r,a,1)` equals `a`; distance to `a` is non-increasing over `t = 0..1` step .1. `e2e/dock.spec.ts`: for each id, scroll so its section is centered; exactly one `[data-icon=<id>]` is visible (`count(visible) === 1` across all matching); its rect lies inside the section's panel rect and within 80 px of the panel's top-left; at `explode=0` its rect equals the Task 5 ring position (±2 px); after a resize to 390x844 the docked tile is still inside the panel.
- [ ] **Step 2: Run to fail. Step 3: Implement. Step 4: Run** `npx vitest run tests/scene && npx playwright test e2e/dock.spec.ts` → PASS.
- [ ] **Step 5: Visual acceptance.** Screenshots mid-flight at explode .6, .8, 1.0 (`t9-*.png`) and each docked corner. Checklist: (a) each logo travels from its ring slot to its own panel, no teleporting; (b) in flight the tile stays upright and the same size or smoothly scaled; (c) docked tiles are aligned identically on all five panels; (d) no tile covers panel text; (e) the transition never shows two copies.
- [ ] **Step 6: Ask Alec to approve** (offer the recording). **Step 7: Commit:** `feat: icon docking from ring to panels`.

---

### Task 10: Extras, footer contact, PDF download
**Model tier:** cost-effective

**Files:**
- Create: `src/sections/Extras.tsx`, `src/sections/Footer.tsx`, `src/ui/DownloadButton.tsx`, `public/resume/alec-yu-resume.pdf`
- Modify: `src/sections/Hero.tsx` (add `<DownloadButton />`), `src/App.tsx`
- Test: `tests/sections/Extras.test.tsx`, `tests/sections/Footer.test.tsx`, `tests/ui/DownloadButton.test.tsx`

**Interfaces:**
- Consumes: `skills`, `certifications`, `projects`, `posts`, `contact` (Task 1), `GlassPanel` (Task 8).
- Produces: `<Extras />` (skills, certifications, projects, posts, in that order, after the five institution sections); `<Footer />` (socials, `tel:`, `mailto:`, PDF download, `<AsciiGlobe />` slot filled in Task 11); `<DownloadButton />` (`<a href="/resume/alec-yu-resume.pdf" download>`), used in the hero and the footer.

- [ ] **Step 1: Copy the PDF.** `mkdir -p public/resume && cp ../career-ops/output/cv-alec-yu-general.pdf public/resume/alec-yu-resume.pdf`; confirm `ls -l` shows a non-empty file (if the source is missing, stop and ask Alec). Run `pdftotext public/resume/alec-yu-resume.pdf - | grep -i github`; if it matches, report it to Alec in the task summary (the PDF is his file and the no-GitHub rule applies to the site, but he should know); do not edit the PDF.
- [ ] **Step 2: Failing tests** (values come from `contact`, which Task 1 pins to `cv.md`).

```ts
import { contact } from '../../src/content/resume'
it('footer links', () => { render(<Footer />)
  expect(screen.getByRole('link',{name:/call|phone|\+?\d/i})).toHaveAttribute('href', `tel:${contact.phone.replace(/[^+\d]/g,'')}`)
  expect(screen.getByRole('link',{name: new RegExp(escapeRe(contact.email))})).toHaveAttribute('href', `mailto:${contact.email}`)
  expect(screen.getByRole('link',{name:/linkedin/i})).toHaveAttribute('href', expect.stringContaining('linkedin.com/in/alec-yu-03a161b6'))
  expect(screen.getByRole('link',{name:/medium/i})).toHaveAttribute('href', expect.stringContaining('medium.com/@alecyuverymuch')) })
it('no github link anywhere in footer or extras', () => { render(<><Extras /><Footer /></>); document.querySelectorAll('a').forEach(a => expect(a.href).not.toMatch(/github/i)) })
it('download link', () => { render(<DownloadButton />); const a = screen.getByRole('link',{name:/download/i}); expect(a).toHaveAttribute('download'); expect(a).toHaveAttribute('href','/resume/alec-yu-resume.pdf') })
it('extras order and counts', () => { /* headings Skills, Certifications, Projects, Writing in order; 2 certs; 2 projects; 3 post links with rel noopener */ })
```

- [ ] **Step 3: Run to fail. Step 4: Implement. Step 5: Run** `npx vitest run` → PASS; also `curl -sI localhost:5173/resume/alec-yu-resume.pdf` returns `200` with `application/pdf`. **Step 6: Commit:** `feat: extras, footer contact and PDF download`.

---

### Task 11: ASCII globe
**Model tier:** cost-effective

**Files:**
- Create: `src/sections/AsciiGlobe.tsx`, `src/sections/globe/renderGlobe.ts`, `src/sections/globe/land.ts` (coarse land mask, about 72x36 booleans, generated once from public-domain data by the builder)
- Modify: `src/sections/Footer.tsx`
- Test: `tests/sections/renderGlobe.test.ts`, `tests/sections/AsciiGlobe.test.tsx`

**Interfaces:**
- Produces: `renderGlobeFrame(angle:number, cols:number, rows:number): string` (exactly `rows` lines joined by `\n`, each `cols` characters, pure and deterministic; characters outside the sphere are spaces; the globe is a sphere with a lit side shaded by a character ramp and land drawn denser than sea); `<AsciiGlobe />` (`<pre role="img" aria-label="Rotating globe">`, about 15 fps via `requestAnimationFrame` throttling, paused when offscreen via `IntersectionObserver`, fixed angle when `store.reducedMotion`). Size and character ramp are the builder's call.

- [ ] **Step 1: Failing tests.**

```ts
const f = (a: number) => renderGlobeFrame(a, 40, 20)
it('has the requested shape', () => { const l = f(0).split('\n'); expect(l).toHaveLength(20); l.forEach(x => expect(x).toHaveLength(40)) })
it('corners are empty', () => { const l = f(0).split('\n'); expect(l[0][0]).toBe(' '); expect(l[19][39]).toBe(' ') })
it('rotation changes the frame', () => expect(f(0)).not.toBe(f(Math.PI / 2)))
it('is periodic and deterministic', () => { expect(f(1)).toBe(f(1 + 2 * Math.PI)); expect(f(1)).toBe(f(1)) })
it('is not blank', () => expect(f(0).replace(/\s/g, '').length).toBeGreaterThan(100))
// AsciiGlobe.test.tsx: with reducedMotion true and fake timers advanced 1000 ms, textContent is unchanged; with it false, it changes within 500 ms.
```

- [ ] **Step 2: Run to fail. Step 3: Implement** (orthographic projection, per-cell ray test, lambert shade, longitude offset `angle`). **Step 4: Run** `npx vitest run` → PASS. **Step 5: Screenshot** the footer `e2e/shots/t11-footer.png`; confirm it reads as a globe with continents. **Step 6: Commit:** `feat: ASCII globe in footer`.

---

### Task 12: Design and quality pass
**Model tier:** most-capable

**Files:**
- Create: `e2e/a11y.spec.ts`, `e2e/perf.spec.ts`, `e2e/full.spec.ts`
- Modify: any file the skills' findings touch; `package.json` (devDependency `@axe-core/playwright`)

**Interfaces:** Consumes everything above. Produces no new public names.

- [ ] **Step 1: Design skills.** Invoke each skill with the Skill tool against the running site and apply its findings, in this order: `design-taste-frontend` (typography choice for the name and body, within the anti-goals; replaces the Task 3 placeholder face), `impeccable` (critique and polish), `motion` (explosion, hover and docking timing, reduced-motion behaviour), `antialgorithm` (any creative choice still left at the default), then `unslop-ui` last (copy and decorative chrome). Record in the commit body what each changed.
- [ ] **Step 2: Full e2e.** `e2e/full.spec.ts` covers the success list: every icon click lands on the right section; at `?tier=none` all resume text (every `institutions` bullet, engagement bullets, skills, certifications, projects, posts) is present in `document.body.innerText` and a text range can be selected in each section; the string "github" appears nowhere in the DOM. Run `npx playwright test` → all PASS on both projects.
- [ ] **Step 3: Accessibility check.** `npm i -D @axe-core/playwright`; `e2e/a11y.spec.ts` runs axe on the page in `high` and `none` tiers and on mobile: zero `serious` or `critical` violations. Manually: Tab order is ring tiles (in ring order) then section content, focus rings visible on dark ground, `h1` present, `prefers-reduced-motion` honoured (Tasks 4 and 7 tests still pass).
- [ ] **Step 4: Performance check.** `e2e/perf.spec.ts`, run headed with `PERF=1 npx playwright test e2e/perf.spec.ts --headed` using the Mac GPU (`--use-angle=metal`), samples `requestAnimationFrame` deltas over a 4 s scroll from 0 to the end at 1440x900. Starting budgets (builder may tighten, not loosen): p95 frame at most 20 ms in high tier; low tier at most 20 ms under 4x CPU throttle; `npm run build` then gzip total JS at most 600 KB (`gzip -c dist/assets/*.js | wc -c`); `shards.glb` under 3 MB and `shards-low.glb` under 1 MB (Task 2 test still passes); no request to a third-party host (`page.on('request')` host allowlist is `localhost`).
- [ ] **Step 5: Anti-goals and success checklist** against screenshots at 1440x900, 1920x1080 and 390x844 (`e2e/shots/t12-*.png`): (a) glass reads as real, not geometric; (b) no default-glassmorphism cues anywhere; (c) icons sit on an even ring and never drift; (d) no effect hurts text legibility; (e) a reader at any of the five labs would not call it a "Claude resume" (check the hero line, first bullets, skills order, section headings); (f) Omniverse and the certifications are present at normal weight.
- [ ] **Step 6: Ask Alec to look at the live site and approve**, with the screenshots and the perf numbers. **Step 7: Commit:** `chore: design, accessibility and performance pass`.
