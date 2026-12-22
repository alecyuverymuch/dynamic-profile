import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { Backing } from './Backing'
import { Dust } from './Dust'
import { Effects } from './Effects'
import { GlassCapture } from './glassMaterial'
import { CAMERA, worldSize } from './layout'
import { Lighting } from './Lighting'
import { NameType } from './NameType'
import { SHARDS_URL, Shards, useShardRest } from './Shards'

declare global {
  interface Window {
    /** DEV only: true once the model is loaded and frames have been drawn. */
    __ready?: boolean
    /** DEV only: the zustand store. */
    __store?: typeof useStore
  }
}

/** DEV only: `?still=1` freezes idle drift and grain so screenshots are deterministic. */
const STILL = import.meta.env.DEV && new URLSearchParams(window.location.search).get('still') === '1'

const POINTER_LERP = 0.06
/** Frames drawn with everything present before the scene is reported ready. */
const SETTLE_FRAMES = 3

if (import.meta.env.DEV) window.__store = useStore

function RestShards() {
  return <Shards rest={useShardRest(SHARDS_URL)} />
}

function Pane() {
  const tilt = useRef<THREE.Group>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const settled = useRef(0)
  const size = useThree(s => s.size)
  const world = worldSize(size)

  useFrame(({ clock }, delta) => {
    const { pointer: target, reducedMotion } = useStore.getState()
    // 0.06 per frame at 60 fps, independent of the actual frame rate
    const k = 1 - Math.pow(1 - POINTER_LERP, delta * 60)
    pointer.current.x += (target.x - pointer.current.x) * k
    pointer.current.y += (target.y - pointer.current.y) * k
    const idle = STILL || reducedMotion ? 0 : 1
    const t = clock.elapsedTime
    tilt.current?.rotation.set(
      pointer.current.y * 0.16 + Math.cos(t * 0.2) * 0.02 * idle,
      pointer.current.x * 0.22 + Math.sin(t * 0.25) * 0.03 * idle,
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
      <group ref={tilt} position={[Math.min(world.width * 0.5 * 0.3, 24), 5, 0]}>
        <Backing />
        <NameType />
        <Suspense fallback={null}>
          <RestShards />
        </Suspense>
        <Dust />
      </group>
    </>
  )
}

/** The real-time glass hero: a fixed, non-interactive layer behind the page. */
export function GlassScene() {
  useEffect(() => {
    if (import.meta.env.DEV) window.__ready = false
    const onMove = (e: PointerEvent) =>
      useStore.getState().setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  return (
    <div className="glass-scene" aria-hidden="true">
      <Canvas
        dpr={[1, 2]}
        camera={{ fov: CAMERA.fov, near: 1, far: 500, position: [0, 0, CAMERA.z] }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.05
        }}
      >
        <color attach="background" args={['#030404']} />
        <GlassCapture>
          <Pane />
        </GlassCapture>
        <Effects still={STILL} />
      </Canvas>
    </div>
  )
}
