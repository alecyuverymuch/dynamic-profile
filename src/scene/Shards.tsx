import { useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react'
import type * as THREE from 'three'
import { useStore } from '../state/store'
import { flightAt, shardFlight, type ShardPose } from './explode'
import { explodeShown } from './explodeShown'
import { useGlassMaterials } from './glassContext'
import { shardsUrl, useShardParts, type ShardRest } from './shardModel'

const giveUp = () => useStore.getState().setTier('none')

class RenderFailure extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    giveUp()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * Wraps everything that needs the model. If drawing it throws, or the browser takes the
 * WebGL context away, the page drops to the `none` tier and shows the still image
 * instead of an empty pane. (A model that fails to load is handled by <Shards> itself.)
 * Put the Suspense boundary inside it.
 */
export function ShardsGuard({ children }: { children: ReactNode }) {
  const canvas = useThree(s => s.gl.domElement)
  useEffect(() => {
    canvas.addEventListener('webglcontextlost', giveUp)
    return () => canvas.removeEventListener('webglcontextlost', giveUp)
  }, [canvas])
  return <RenderFailure>{children}</RenderFailure>
}

declare global {
  interface Window {
    /** DEV only: shards drawn in the last frame (0 once the explosion is complete). */
    __visibleShards?: number
  }
}

/**
 * Every shard, all sharing one face and one edge material: at its rest transform while
 * the explosion is at 0, otherwise where `flightAt` puts it for `explodeShown.value`.
 * `rest` must come from `useShardRest(shardsUrl(tier))` for the current tier. If that
 * model could not be loaded, the page drops to the `none` tier.
 *
 * The shared glass cannot carry an opacity per shard, so a piece fades by shrinking, and
 * is not drawn at all at opacity 0. Transforms are written straight to the objects, once
 * per frame in which the progress changed: no React render, no allocation.
 */
export function Shards({ rest }: { rest: ShardRest[] }) {
  const tier = useStore(s => s.tier)
  const { face, edge } = useGlassMaterials(tier)
  const parts = useShardParts(shardsUrl(tier))
  const failed = parts.size === 0
  useEffect(() => {
    if (failed) giveUp()
  }, [failed])

  const flights = useMemo(() => rest.map((shard, i) => shardFlight(shard, i)), [rest])
  const groups = useRef<(THREE.Group | null)[]>([])
  const pose = useRef<ShardPose>({ position: [0, 0, 0], rotation: [0, 0, 0], opacity: 1 })
  /** What the objects currently show: the progress, and the flights it was applied to. */
  const applied = useRef<{ progress: number; flights: unknown }>({ progress: -1, flights: null })

  useFrame(() => {
    if (!face || !edge) return
    const progress = explodeShown.value
    explodeShown.snap = false
    if (applied.current.progress === progress && applied.current.flights === flights) return
    applied.current.progress = progress
    applied.current.flights = flights
    const out = pose.current
    let visible = 0
    for (let i = 0; i < rest.length; i++) {
      const group = groups.current[i]
      if (!group) continue
      flightAt(flights[i], rest[i], progress, out)
      group.visible = out.opacity > 0
      if (!group.visible) continue
      visible++
      group.position.set(out.position[0], out.position[1], out.position[2])
      group.rotation.set(out.rotation[0], out.rotation[1], out.rotation[2])
      group.scale.setScalar(out.opacity)
    }
    if (import.meta.env.DEV) window.__visibleShards = visible
  }, -2)

  return (
    <group name="shards">
      {face &&
        edge &&
        rest.map((shard, i) => (
          <group
            key={shard.name}
            name={shard.name}
            ref={group => {
              groups.current[i] = group
            }}
            position={shard.position}
            rotation={shard.rotation}
          >
            {parts.get(shard.name)?.map((part, j) => (
              <mesh key={j} geometry={part.geometry} material={part.kind === 'edge' ? edge : face} />
            ))}
          </group>
        ))}
    </group>
  )
}
