/**
 * Adaptive pixel ratio: the decision, kept free of React and three so it can be tested.
 *
 * The scene's cost is almost all per-pixel, so the pixel ratio is the one dial that buys
 * frame time back. A window of frames is judged by its mean frame time, which reads the
 * same whether or not the display paces the frames: a scene that costs 5% more than the
 * budget either runs 5% slow or, on a 60 Hz display, misses one refresh in twenty, and
 * both add 5% to the mean.
 *
 * Frame times seen from the page are locked to the refresh, so a window that is on
 * budget says nothing about how much room is left: the only way to learn whether a
 * higher ratio fits is to try it. The rule is therefore
 *
 * - slow window  -> drop at once, by as much as the overrun suggests;
 * - calm windows -> after `wait` of them in a row, try one step up;
 * - a trial that is not calm in its very next window is taken back, and `wait` doubles,
 *   so a machine that cannot hold more is asked less and less often;
 * - anything between calm and slow changes nothing (the dead band).
 */
export const ADAPTIVE = {
  /** One 60 Hz refresh. */
  budgetMs: 16.7,
  /** A window whose mean frame time is at least this many budgets is slow. */
  slow: 1.05,
  /** A window whose mean frame time is at most this many budgets is calm. */
  calm: 1.02,
  /**
   * A frame counts for at most this many budgets in that mean, so one long hitch (a
   * collection pause, a decode) weighs as one missed refresh and not as a slow second.
   */
  hitch: 2,
  /** Ratio change per raise, and the grid a drop lands on. */
  step: 0.25,
  /** A drop aims this far under the budget. */
  headroom: 0.85,
  /** Calm windows needed before the first raise. Doubles after every raise taken back. */
  firstWait: 8,
  /** Fewer usable frames than this and the window is not judged. */
  minSamples: 20,
  /** Longer than this is a stall (hidden tab, a compile), not a frame. */
  stallMs: 250,
} as const

export interface RatioState {
  /** The pixel ratio to render at. */
  ratio: number
  /** Calm windows in a row so far. */
  calm: number
  /** Calm windows required before the next raise. */
  wait: number
  /** While a raise is on trial: the ratio to go back to if it fails. */
  probing: number | null
}

export interface RatioRange {
  min: number
  max: number
}

/** The pixel ratio never leaves this range, whatever the display's own is. */
export const RATIO_RANGE: RatioRange = { min: 1, max: 2 }

export function initialRatioState(ratio: number): RatioState {
  return { ratio, calm: 0, wait: ADAPTIVE.firstWait, probing: null }
}

/**
 * Given one window of frame times in milliseconds and the state after the previous
 * window, returns the state for the next. Returns the same object when nothing changes.
 */
export function nextRatioState(frameTimes: readonly number[], state: RatioState, range: RatioRange): RatioState {
  // the window moved to a display with a lower ratio: more pixels than it has are wasted
  if (state.ratio > range.max) return initialRatioState(range.max)
  const frames = frameTimes.filter(t => t > 0 && t <= ADAPTIVE.stallMs)
  if (frames.length < ADAPTIVE.minSamples) return state

  const budget = ADAPTIVE.budgetMs
  const judged = frames.reduce((sum, t) => sum + Math.min(t, budget * ADAPTIVE.hitch), 0) / frames.length
  const calm = judged <= budget * ADAPTIVE.calm
  const slow = judged >= budget * ADAPTIVE.slow

  if (state.probing !== null) {
    if (calm) return { ...state, calm: 1, probing: null }
    return { ratio: state.probing, calm: 0, wait: state.wait * 2, probing: null }
  }

  if (slow) {
    if (state.ratio <= range.min) return state.calm === 0 ? state : { ...state, calm: 0 }
    const mean = frames.reduce((sum, t) => sum + t, 0) / frames.length
    // cost grows with the pixel count, that is with the square of the ratio
    const target = state.ratio * Math.sqrt((budget * ADAPTIVE.headroom) / mean)
    const onGrid = range.min + Math.floor((target - range.min) / ADAPTIVE.step) * ADAPTIVE.step
    const ratio = Math.max(range.min, Math.min(state.ratio - ADAPTIVE.step, onGrid))
    return { ...state, ratio, calm: 0 }
  }

  if (!calm) return state.calm === 0 ? state : { ...state, calm: 0 }

  if (state.ratio >= range.max) return state
  if (state.calm + 1 < state.wait) return { ...state, calm: state.calm + 1 }
  return {
    ratio: Math.min(range.max, state.ratio + ADAPTIVE.step),
    calm: 0,
    wait: state.wait,
    probing: state.ratio,
  }
}
