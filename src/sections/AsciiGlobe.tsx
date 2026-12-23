import { useEffect, useRef } from 'react'
import { useStore } from '../state/store'
import { renderGlobeFrame } from './globe/renderGlobe'

/** The size of the character grid: twice as wide as tall, so that its box is square. */
const COLS = 64
const ROWS = 32
const FRAME_MS = 1000 / 15
/** One turn in 30 seconds. */
const RADIANS_PER_MS = (2 * Math.PI) / 30_000

/**
 * A slowly turning globe in characters. It only draws while it is on screen, and holds
 * still under reduced motion. Frames are written straight to the element, not through
 * React.
 */
export function AsciiGlobe() {
  const ref = useRef<HTMLPreElement>(null)
  const reducedMotion = useStore(s => s.reducedMotion)

  useEffect(() => {
    const pre = ref.current!
    let angle = 0
    pre.textContent = renderGlobeFrame(angle, COLS, ROWS)
    if (reducedMotion) return

    /** the pending frame; 0 while paused */
    let request = 0
    let last: number | undefined
    const tick = (now: number) => {
      request = requestAnimationFrame(tick)
      last ??= now
      // a little slack: a 60Hz display's fourth frame can arrive just short of the interval
      if (now - last < FRAME_MS - 1) return
      // no jump after a stall or a hidden tab
      angle += Math.min(now - last, 2 * FRAME_MS) * RADIANS_PER_MS
      last = now
      pre.textContent = renderGlobeFrame(angle, COLS, ROWS)
    }
    const run = (visible: boolean) => {
      if (visible && !request) {
        last = undefined
        request = requestAnimationFrame(tick)
      } else if (!visible) {
        cancelAnimationFrame(request)
        request = 0
      }
    }

    if (typeof IntersectionObserver === 'undefined') {
      run(true)
      return () => run(false)
    }
    const watch = new IntersectionObserver(entries => run(entries[entries.length - 1].isIntersecting))
    watch.observe(pre)
    return () => {
      watch.disconnect()
      run(false)
    }
  }, [reducedMotion])

  return <pre ref={ref} className="footer-globe" role="img" aria-label={reducedMotion ? 'Globe' : 'Rotating globe'} />
}
