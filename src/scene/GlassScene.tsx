import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { AdaptiveRatio } from './AdaptiveRatio'
import { Backing } from './Backing'
import { DescentBackground } from './DescentBackground'
import { Dust } from './Dust'
import { Effects } from './Effects'
import { explodeShown } from './explodeShown'
import { GlassCapture } from './glassMaterial'
import { GlassTiles } from './GlassTiles'
import { CAMERA, heroLayout, IDLE_TILT, namePlacement, TILT } from './layout'
import { Lighting } from './Lighting'
import { NameType } from './NameType'
import { RATIO_RANGE } from './pixelRatio'
import { Shards, ShardsGuard } from './Shards'
import { shardsUrl, useShardRest } from './shardModel'

declare global {
  interface Window {
    /** DEV only: true once the model is loaded and frames have been drawn. */
    __ready?: boolean
    /** DEV only: the zustand store. */
    __store?: typeof useStore
    /** DEV only: the explosion progress as last drawn (it trails `store.explode`). */
    __explodeShown?: number
    /** DEV only: the canvas's current frame loop. */
    __frameloop?: 'always' | 'demand'
    /** DEV only: the pane's smoothed pointer has reached the real one (always, under ?still=1). */
    __pointerAtRest?: boolean
    /** DEV only: the Descent background as last drawn; `frames` counts frames it drew. */
    __descent?: { opacity: number; point: [number, number]; frames: number; restarts: number }
    /** DEV only: frames the idle redraw has asked for. */
    __idleRedraw?: { ticks: number }
  }
}

const QUERY = new URLSearchParams(import.meta.env.DEV ? window.location.search : '')
/**
 * DEV only: `?still=1` freezes idle drift, grain and the adaptive pixel ratio so
 * screenshots are deterministic.
 */
const STILL = QUERY.get('still') === '1'
/** DEV only: `?dpr=1.5` pins the pixel ratio, for measuring. */
const PINNED_RATIO = Number(QUERY.get('dpr')) || null
/** DEV only: `?loop=always` never idles the frame loop, for measuring the cost of a frame. */
const LOOP_ALWAYS = QUERY.get('loop') === 'always'

/** The low tier never renders above this pixel ratio. */
const LOW_MAX_RATIO = 1.5

const POINTER_LERP = 0.06
/** The drawn explosion closes this share of its gap to the scroll position per 60 fps frame. */
const EXPLODE_LERP = 0.2
/** Closer than this, it is there. */
const EXPLODE_SNAP = 2e-4
/** Frames drawn with everything present before the scene is reported ready. */
const SETTLE_FRAMES = 3

if (import.meta.env.DEV) window.__store = useStore

/** Once the glass has cleared, the Descent background is redrawn this often. */
const IDLE_REDRAW_MS = 33

/**
 * Asks for a frame every IDLE_REDRAW_MS while `on` (the loop is on demand), so the
 * Descent background keeps moving at about 30 fps. Never while the tab is hidden.
 */
function IdleRedraw({ on }: { on: boolean }) {
  const invalidate = useThree(s => s.invalidate)
  useEffect(() => {
    if (!on) return
    let timer: ReturnType<typeof setInterval> | null = null
    const tick = () => {
      if (document.hidden) return
      if (import.meta.env.DEV) window.__idleRedraw = { ticks: (window.__idleRedraw?.ticks ?? 0) + 1 }
      invalidate()
    }
    const start = () => {
      if (timer === null && !document.hidden) timer = setInterval(tick, IDLE_REDRAW_MS)
    }
    const stop = () => {
      if (timer !== null) clearInterval(timer)
      timer = null
    }
    const onVisibility = () => (document.hidden ? stop() : start())
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [on, invalidate])
  return null
}

function RestShards() {
  const tier = useStore(s => s.tier)
  return <Shards rest={useShardRest(shardsUrl(tier))} />
}

/**
 * `onCleared(true)` once the explosion is drawn complete (no shard left to draw),
 * `onCleared(false)` when it is drawn less than complete again.
 */
function Pane({ onCleared }: { onCleared: (cleared: boolean) => void }) {
  const tilt = useRef<THREE.Group>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const settled = useRef(0)
  const cleared = useRef(false)
  /** Time the scene has actually been running; the frame loop's own clock restarts. */
  const time = useRef(0)
  const { width, height } = useThree(s => s.size)
  // recomputed whenever the canvas is resized
  const layout = useMemo(() => heroLayout({ width, height }), [width, height])
  const name = useMemo(() => namePlacement(layout), [layout])

  // First in every frame: move the drawn explosion toward the scroll position.
  useFrame((_, delta) => {
    const { explode, reducedMotion } = useStore.getState()
    const gap = explode - explodeShown.value
    if (explodeShown.snap || STILL || reducedMotion || Math.abs(gap) < EXPLODE_SNAP) explodeShown.value = explode
    else explodeShown.value += gap * (1 - Math.pow(1 - EXPLODE_LERP, Math.min(delta, 0.1) * 60))
    if (import.meta.env.DEV) window.__explodeShown = explodeShown.value
    // only once the shards are in and have been drawn: until then a deep link's frame
    // loop must keep running, or the model would never be shown at all
    const now = explodeShown.value >= 1 && settled.current > SETTLE_FRAMES
    if (now !== cleared.current) {
      cleared.current = now
      onCleared(now)
    }
  }, -3)

  useFrame(({ frameloop }, delta) => {
    // Idle (the glass has cleared), frames come only for the Descent background: the
    // pane holds still, or its metal backing would turn with the pointer behind the
    // sections and the room's strips glide across it.
    if (frameloop === 'demand') return
    const { pointer: target, reducedMotion } = useStore.getState()
    // a frame after a pause (the loop was on demand) is not a long frame
    const dt = Math.min(delta, 0.1)
    // 0.06 per frame at 60 fps, independent of the actual frame rate; under ?still=1 the
    // pane is where the pointer says at once, so a screenshot does not depend on frame count
    const k = STILL ? 1 : 1 - Math.pow(1 - POINTER_LERP, dt * 60)
    pointer.current.x += (target.x - pointer.current.x) * k
    pointer.current.y += (target.y - pointer.current.y) * k
    if (import.meta.env.DEV) window.__pointerAtRest = pointer.current.x === target.x && pointer.current.y === target.y
    const idle = STILL || reducedMotion ? 0 : 1
    time.current += dt
    const t = time.current
    tilt.current?.rotation.set(
      pointer.current.y * TILT.x + Math.cos(t * 0.2) * IDLE_TILT.x * idle,
      pointer.current.x * TILT.y + Math.sin(t * 0.25) * IDLE_TILT.y * idle,
      0,
    )
  }, -2)

  // Counts frames drawn with everything present; in DEV, reports the scene ready.
  useFrame(({ scene }) => {
    if (settled.current > SETTLE_FRAMES) return
    if (!scene.getObjectByName('shard_000') || !scene.getObjectByName('name-type')) return
    if (++settled.current > SETTLE_FRAMES && import.meta.env.DEV) window.__ready = true
  })

  return (
    <>
      <Lighting pointer={pointer} />
      {/* The pane turns about the impact point, so the icon ring around it holds still. */}
      <ShardsGuard>
        <group ref={tilt} position={[layout.impact[0], layout.impact[1], 0]}>
          <Backing />
          <NameType position={name.position} scale={name.scale} />
          <Suspense fallback={null}>
            <RestShards />
          </Suspense>
          <Dust />
        </group>
        {/* Outside the tilting group: the tiles are fixed on screen. */}
        <GlassTiles />
      </ShardsGuard>
    </>
  )
}

/**
 * The real-time glass hero: a non-interactive layer behind the page. Mount it only on
 * the `high` and `low` tiers. It is fixed to the viewport, except under reduced motion,
 * where it is the hero's own backdrop and scrolls away with it.
 */
export function GlassScene() {
  const tier = useStore(s => s.tier)
  const reducedMotion = useStore(s => s.reducedMotion)
  const still = STILL || reducedMotion
  /** The adaptive ratio once it has moved off the device's own. */
  const [adapted, setAdapted] = useState<number | null>(null)
  const high = tier === 'high'
  // Nothing moves once the explosion is complete and drawn so: the backing is then only
  // redrawn when something asks for a frame (a resize).
  const atEnd = useStore(s => s.explode === 1)
  const [cleared, setCleared] = useState(false)
  const frameloop = atEnd && cleared && !LOOP_ALWAYS ? 'demand' : 'always'

  useEffect(() => {
    if (import.meta.env.DEV) window.__ready = false
    const onMove = (e: PointerEvent) =>
      useStore.getState().setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  useEffect(() => {
    if (import.meta.env.DEV) window.__frameloop = frameloop
  }, [frameloop])

  // a new canvas starts by drawing the explosion where the page already is
  useEffect(
    () => () => {
      explodeShown.snap = true
    },
    [],
  )

  return (
    <div className={reducedMotion ? 'glass-scene glass-scene--in-hero' : 'glass-scene'} aria-hidden="true">
      <Canvas
        frameloop={frameloop}
        dpr={high ? (PINNED_RATIO ?? adapted ?? [RATIO_RANGE.min, RATIO_RANGE.max]) : [1, LOW_MAX_RATIO]}
        camera={{ fov: CAMERA.fov, near: 1, far: 500, position: [0, 0, CAMERA.z] }}
        // The high tier antialiases in its effect chain. The low tier has none, so it is
        // given the context's own; this is fixed when the context is created.
        gl={{ antialias: !high, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.05
        }}
      >
        <color attach="background" args={['#030404']} />
        <IdleRedraw on={frameloop === 'demand' && !reducedMotion} />
        <GlassCapture>
          <DescentBackground />
          <Pane onCleared={setCleared} />
        </GlassCapture>
        {high && <Effects still={still} />}
        {high && !STILL && !PINNED_RATIO && <AdaptiveRatio onChange={setAdapted} />}
      </Canvas>
    </div>
  )
}
