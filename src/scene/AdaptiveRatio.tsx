import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { initialRatioState, nextRatioState, RATIO_RANGE } from './pixelRatio'

/** Frame times are judged in windows of this length. */
const WINDOW_MS = 1000
/** Frames left out after mounting: shaders compile and textures upload. */
const WARMUP_FRAMES = 45
/** Frames left out after a change of ratio: every buffer is reallocated. */
const SETTLE_FRAMES = 12

const deviceRatio = () => Math.min(RATIO_RANGE.max, Math.max(RATIO_RANGE.min, window.devicePixelRatio || 1))

/**
 * Watches frame times and asks for a lower pixel ratio when the scene misses the frame
 * budget, a higher one again when it has held the budget for a while. The decision is
 * `nextRatioState`; this only feeds it. Starts from the display's own ratio and never
 * exceeds it. Does nothing on a 1x display, where there is nowhere to go.
 */
export function AdaptiveRatio({ onChange }: { onChange: (ratio: number) => void }) {
  const size = useThree(s => s.size)
  // 'demand' while the explosion is complete: frames then come only when something
  // changes, and the time between them says nothing about the load
  const running = useThree(s => s.frameloop === 'always')
  const state = useRef(initialRatioState(deviceRatio()))
  const frames = useRef<number[]>([])
  const elapsed = useRef(0)
  const skip = useRef(WARMUP_FRAMES)

  // A different canvas is a different load: forget what was learned about raises.
  useEffect(() => {
    state.current = { ...initialRatioState(state.current.ratio) }
    frames.current = []
    elapsed.current = 0
  }, [size.width, size.height])

  // Stopping or restarting the loop starts a fresh window. The first frames after a
  // restart are left out as well: the first one's delta spans the whole pause.
  useEffect(() => {
    frames.current = []
    elapsed.current = 0
    if (running) skip.current = Math.max(skip.current, SETTLE_FRAMES)
  }, [running])

  useFrame((_, delta) => {
    if (!running) return
    if (skip.current > 0) {
      skip.current--
      return
    }
    const ms = delta * 1000
    frames.current.push(ms)
    elapsed.current += ms
    if (elapsed.current < WINDOW_MS) return

    const range = { min: RATIO_RANGE.min, max: deviceRatio() }
    const next = nextRatioState(frames.current, state.current, range)
    frames.current = []
    elapsed.current = 0
    if (next.ratio !== state.current.ratio) {
      skip.current = SETTLE_FRAMES
      onChange(next.ratio)
    }
    state.current = next
  })

  return null
}
