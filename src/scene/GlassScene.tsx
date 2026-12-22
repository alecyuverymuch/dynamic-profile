import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { AdaptiveRatio } from './AdaptiveRatio'
import { Backing } from './Backing'
import { Dust } from './Dust'
import { Effects } from './Effects'
import { GlassCapture } from './glassMaterial'
import { HoverShards } from './HoverShards'
import { CAMERA, heroLayout, IDLE_TILT, namePlacement, TILT } from './layout'
import { Lighting } from './Lighting'
import { NameType } from './NameType'
import { RATIO_RANGE } from './pixelRatio'
import { Shards, ShardsGuard, shardsUrl, useShardRest } from './Shards'

declare global {
  interface Window {
    /** DEV only: true once the model is loaded and frames have been drawn. */
    __ready?: boolean
    /** DEV only: the zustand store. */
    __store?: typeof useStore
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

/** The low tier never renders above this pixel ratio. */
const LOW_MAX_RATIO = 1.5

const POINTER_LERP = 0.06
/** Frames drawn with everything present before the scene is reported ready. */
const SETTLE_FRAMES = 3

if (import.meta.env.DEV) window.__store = useStore

function RestShards() {
  const tier = useStore(s => s.tier)
  return <Shards rest={useShardRest(shardsUrl(tier))} />
}

function Pane() {
  const tilt = useRef<THREE.Group>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const settled = useRef(0)
  const { width, height } = useThree(s => s.size)
  // recomputed whenever the canvas is resized
  const layout = useMemo(() => heroLayout({ width, height }), [width, height])
  const name = useMemo(() => namePlacement(layout), [layout])

  useFrame(({ clock }, delta) => {
    const { pointer: target, reducedMotion } = useStore.getState()
    // 0.06 per frame at 60 fps, independent of the actual frame rate
    const k = 1 - Math.pow(1 - POINTER_LERP, delta * 60)
    pointer.current.x += (target.x - pointer.current.x) * k
    pointer.current.y += (target.y - pointer.current.y) * k
    const idle = STILL || reducedMotion ? 0 : 1
    const t = clock.elapsedTime
    tilt.current?.rotation.set(
      pointer.current.y * TILT.x + Math.cos(t * 0.2) * IDLE_TILT.x * idle,
      pointer.current.x * TILT.y + Math.sin(t * 0.25) * IDLE_TILT.y * idle,
      0,
    )
  }, -2)

  useFrame(({ scene }) => {
    if (!import.meta.env.DEV || window.__ready) return
    if (!scene.getObjectByName('shard_000') || !scene.getObjectByName('name-type')) return
    if (++settled.current > SETTLE_FRAMES) window.__ready = true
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
        {/* Outside the tilting group: the tiles are fixed on screen, and so is their border. */}
        <Suspense fallback={null}>
          <HoverShards />
        </Suspense>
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

  useEffect(() => {
    if (import.meta.env.DEV) window.__ready = false
    const onMove = (e: PointerEvent) =>
      useStore.getState().setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  return (
    <div className={reducedMotion ? 'glass-scene glass-scene--in-hero' : 'glass-scene'} aria-hidden="true">
      <Canvas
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
        <GlassCapture>
          <Pane />
        </GlassCapture>
        {high && <Effects still={still} />}
        {high && !STILL && !PINNED_RATIO && <AdaptiveRatio onChange={setAdapted} />}
      </Canvas>
    </div>
  )
}
