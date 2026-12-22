import { expect, it } from 'vitest'
import { ADAPTIVE, initialRatioState, nextRatioState, type RatioState } from '../../src/scene/pixelRatio'

const RANGE = { min: 1, max: 2 }
const frames = (ms: number, n = 60) => Array.from({ length: n }, () => ms)
/** `share` of the frames miss a 60 Hz refresh, the rest land on it. */
const mixed = (share: number, n = 60) => Array.from({ length: n }, (_, i) => (i < n * share ? 33.3 : 16.7))
const run = (state: RatioState, windows: number[][]) => windows.reduce((s, w) => nextRatioState(w, s, RANGE), state)

it('starts at the given ratio with nothing pending', () => {
  expect(initialRatioState(2)).toEqual({ ratio: 2, calm: 0, wait: ADAPTIVE.firstWait, probing: null })
})

it('holds the ratio while frames are on budget', () => {
  expect(nextRatioState(frames(16.7), initialRatioState(2), RANGE).ratio).toBe(2)
})

it('drops in proportion to the overrun: 34 ms at 2x lands at 1.25x in one step', () => {
  expect(nextRatioState(frames(34), initialRatioState(2), RANGE).ratio).toBe(1.25)
})

it('drops one step when the overrun is small', () => {
  // unpaced frames 6% over budget, and the same overrun as a 60 Hz display shows it
  expect(nextRatioState(frames(17.75), initialRatioState(2), RANGE).ratio).toBe(1.75)
  expect(nextRatioState(mixed(0.06, 100), initialRatioState(2), RANGE).ratio).toBe(1.75)
})

it('drops further when every third frame misses a 60 Hz refresh', () => {
  expect(nextRatioState(mixed(0.3), initialRatioState(2), RANGE).ratio).toBe(1.5)
})

it('never goes below the minimum', () => {
  const end = run(initialRatioState(2), [frames(80), frames(80), frames(80)])
  expect(end.ratio).toBe(1)
  expect(nextRatioState(frames(80), end, RANGE)).toEqual(end)
})

it('does not let one long hitch count as a slow second', () => {
  const state = { ...initialRatioState(1.5), calm: 3 }
  const next = nextRatioState([...frames(16.7, 59), 180], state, RANGE)
  expect(next.ratio).toBe(1.5)
  // it weighs as a single missed refresh, which a calm window may have
  expect(next.calm).toBe(4)
})

it('does not react to a couple of missed frames (dead band between calm and slow)', () => {
  const state = { ...initialRatioState(1.5), calm: 3 }
  const next = nextRatioState(mixed(2 / 60), state, RANGE)
  expect(next.ratio).toBe(1.5)
  // neither slow enough to drop nor calm enough to count towards a raise
  expect(next.calm).toBe(0)
})

it('ignores stalls such as a hidden tab, and windows too short to judge', () => {
  const start = initialRatioState(2)
  expect(nextRatioState([...frames(16.7, 59), 4000], start, RANGE).ratio).toBe(2)
  expect(nextRatioState(frames(40, ADAPTIVE.minSamples - 1), start, RANGE)).toEqual(start)
  expect(nextRatioState([], start, RANGE)).toEqual(start)
})

it('raises one step only after a run of calm windows', () => {
  let state = initialRatioState(1)
  for (let i = 0; i < ADAPTIVE.firstWait - 1; i++) {
    state = nextRatioState(frames(16.7), state, RANGE)
    expect(state.ratio).toBe(1)
  }
  state = nextRatioState(frames(16.7), state, RANGE)
  expect(state.ratio).toBe(1.25)
  expect(state.probing).toBe(1)
})

it('never raises past the maximum', () => {
  const calm = Array.from({ length: 200 }, () => frames(16.7))
  expect(run(initialRatioState(1.75), calm).ratio).toBe(2)
  // a device ratio off the step grid is the ceiling, not the next grid line
  const odd = calm.reduce((s, w) => nextRatioState(w, s, { min: 1, max: 1.4 }), initialRatioState(1))
  expect(odd.ratio).toBe(1.4)
})

it('keeps a raise that holds the budget', () => {
  const probing: RatioState = { ratio: 1.25, calm: 0, wait: ADAPTIVE.firstWait, probing: 1 }
  const next = nextRatioState(frames(16.7), probing, RANGE)
  expect(next).toMatchObject({ ratio: 1.25, probing: null, wait: ADAPTIVE.firstWait })
})

it('takes back a raise that is not clean, and waits twice as long before the next', () => {
  const probing: RatioState = { ratio: 1.25, calm: 0, wait: ADAPTIVE.firstWait, probing: 1 }
  // two missed frames: inside the dead band, but a raise has to be calm to be kept
  const next = nextRatioState(mixed(2 / 60), probing, RANGE)
  expect(next).toEqual({ ratio: 1, calm: 0, wait: ADAPTIVE.firstWait * 2, probing: null })
})

it('does not oscillate on a machine that can only hold 1x: raises get rarer each time', () => {
  // 1x is on budget, anything above misses every other frame
  const sim = (ratio: number) => (ratio > 1 ? mixed(0.5) : frames(16.7))
  let state = initialRatioState(2)
  const raisedAt: number[] = []
  for (let second = 0; second < 600; second++) {
    const next = nextRatioState(sim(state.ratio), state, RANGE)
    if (next.ratio > state.ratio) raisedAt.push(second)
    state = next
  }
  expect(state.ratio).toBe(1)
  const gaps = raisedAt.slice(1).map((t, i) => t - raisedAt[i])
  expect(gaps.length).toBeGreaterThan(1)
  gaps.forEach((gap, i) => i > 0 && expect(gap).toBeGreaterThan(gaps[i - 1] * 1.5))
  // ten minutes, a handful of one-second trials
  expect(raisedAt.length).toBeLessThanOrEqual(7)
})

it('settles and stays put on a machine with room to spare', () => {
  const windows = Array.from({ length: 120 }, () => frames(8.3))
  const state = run(initialRatioState(2), windows)
  expect(state.ratio).toBe(2)
})

it('comes down at once when the display ratio falls below the current one', () => {
  const next = nextRatioState([], { ...initialRatioState(1.75), calm: 5 }, { min: 1, max: 1 })
  expect(next).toEqual(initialRatioState(1))
})
