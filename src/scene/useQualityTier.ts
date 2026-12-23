import { useState } from 'react'
import { useStore, type Tier } from '../state/store'

export type { Tier }

export interface TierEnv {
  webgl2: boolean
  coarsePointer: boolean
  /** Viewport width in CSS pixels. */
  width: number
  /** Logical processors. */
  cores: number
}

/** Below this width the page is a phone layout. */
export const LOW_MAX_WIDTH = 768
/** At or below this many logical processors the machine gets the cheap glass. */
export const LOW_MAX_CORES = 4

/**
 * Which glass a device gets.
 *
 * - `none`: no WebGL2. A still image stands in for the scene.
 * - `low`: touch-first devices, phone-width viewports, and machines with four cores or
 *   fewer. None of these is a measure of the GPU, only the best hints a page gets
 *   before it has drawn anything.
 * - `high`: everything else. That covers the one fixed bound (fine pointer, 1280 px or
 *   wider, 8 or more cores) and also narrower desktop windows and 6-core desktops; the
 *   adaptive pixel ratio is what keeps those inside the frame budget.
 */
export function detectTier(env: TierEnv): Tier {
  if (!env.webgl2) return 'none'
  if (env.coarsePointer || env.width < LOW_MAX_WIDTH || env.cores <= LOW_MAX_CORES) return 'low'
  return 'high'
}

/**
 * Probe contexts that could not be released. Kept for the page's life: when the garbage
 * collector finalises a live WebGL context, Chrome waits for the GPU to drain (glFinish)
 * on the main thread, which while the glass is drawing is a frame of 0.6 to 1.6 s, at
 * whatever moment the collector picks, typically during the first scroll.
 */
const unreleasedProbes: WebGL2RenderingContext[] = []

function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return false
    // hand the probe context back at once: browsers cap how many a page may hold, and a
    // lost context costs nothing when it is collected
    const lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    else unreleasedProbes.push(gl)
    return true
  } catch {
    return false
  }
}

function readEnv(): TierEnv {
  return {
    webgl2: hasWebGL2(),
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    width: window.innerWidth,
    // not reported by every browser; an unknown count is not evidence of a weak machine
    cores: navigator.hardwareConcurrency ?? 8,
  }
}

const TIERS: readonly Tier[] = ['high', 'low', 'none']

/** DEV only: `?tier=high|low|none` forces a tier. */
function forcedTier(): Tier | null {
  if (!import.meta.env.DEV) return null
  const asked = new URLSearchParams(window.location.search).get('tier')
  return TIERS.find(t => t === asked) ?? null
}

/**
 * Detects the tier and the reduced-motion preference once, on first render, and writes
 * both to the store before any child reads them, so the canvas is never mounted on a
 * device that cannot draw it. Returns the store's tier, which can still fall to `none`
 * later (model failed to load, WebGL context lost).
 */
export function useQualityTier(): Tier {
  useState(() => {
    const { setTier, setReducedMotion } = useStore.getState()
    setTier(forcedTier() ?? detectTier(readEnv()))
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    return null
  })
  return useStore(s => s.tier)
}
