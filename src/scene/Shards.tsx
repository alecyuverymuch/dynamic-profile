import { useFrame, useThree } from '@react-three/fiber'
import { Component, use, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { useStore, type Tier } from '../state/store'
import { flightAt, shardFlight, type ShardPose } from './explode'
import { explodeShown } from './explodeShown'
import { useGlassMaterials } from './glassMaterial'
import { seededRandom } from './random'

export const SHARDS_URL = `${import.meta.env.BASE_URL}models/shards.glb`
export const SHARDS_LOW_URL = `${import.meta.env.BASE_URL}models/shards-low.glb`

/** The model a tier draws: the full fracture on `high`, the 70-piece one otherwise. */
export const shardsUrl = (tier: Tier): string => (tier === 'high' ? SHARDS_URL : SHARDS_LOW_URL)

export type ShardRest = { name: string; position: [number, number, number]; rotation: [number, number, number] }

export type ShardPart = { geometry: THREE.BufferGeometry; kind: 'face' | 'edge' }

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true

const models = new Map<string, Promise<THREE.Group | null>>()

/**
 * Plain, uncompressed GLB, so the bare loader is enough: no decoder is bundled or fetched.
 * A model that cannot be fetched or parsed resolves to null instead of throwing: an error
 * thrown inside the canvas is reported as uncaught even when a boundary handles it.
 */
function loadModel(url: string): Promise<THREE.Group | null> {
  let model = models.get(url)
  if (!model) {
    model = new GLTFLoader().loadAsync(url).then(
      gltf => gltf.scene,
      (error: unknown) => {
        console.warn(`Glass model ${url} did not load; showing the still image instead.`, error)
        return null
      },
    )
    models.set(url, model)
  }
  return model
}

const NO_NODES: THREE.Object3D[] = []

/** The shard nodes of a model; empty if it failed to load. Suspends while it loads. */
function useShardNodes(url: string): THREE.Object3D[] {
  const scene = use(loadModel(url))
  return useMemo(() => scene?.children.filter(o => /^shard_\d{3}$/.test(o.name)) ?? NO_NODES, [scene])
}

/** Each shard's rest transform, as authored in the GLB. */
export function useShardRest(url: string): ShardRest[] {
  const nodes = useShardNodes(url)
  return useMemo(
    () =>
      nodes.map(o => ({
        name: o.name,
        position: [o.position.x, o.position.y, o.position.z],
        rotation: [o.rotation.x, o.rotation.y, o.rotation.z],
      })),
    [nodes],
  )
}

/**
 * Geometry of each shard, split into the flat faces and the fracture edges. The geometries
 * are the loaded model's own, shared by everything that draws them.
 */
export function useShardParts(url: string): Map<string, ShardPart[]> {
  const nodes = useShardNodes(url)
  return useMemo(() => {
    const parts = new Map<string, ShardPart[]>()
    const random = seededRandom(977)
    for (const node of nodes) {
      const meshes = isMesh(node) ? [node] : node.children.filter(isMesh)
      // One slope per shard, in -1..1: each piece is a slightly different wedge, so what is
      // seen through it jumps at the cracks. Scaled by GLASS.face.wedge in the face shader.
      const wedge = [random() * 2 - 1, random() * 2 - 1]
      for (const m of meshes) {
        if (m.geometry.hasAttribute('shardWedge')) continue
        const values = new Float32Array(m.geometry.getAttribute('position').count * 2)
        for (let i = 0; i < values.length; i += 2) values.set(wedge, i)
        m.geometry.setAttribute('shardWedge', new THREE.BufferAttribute(values, 2))
      }
      parts.set(
        node.name,
        meshes.map(m => ({
          geometry: m.geometry,
          kind: (m.material as THREE.Material).name === 'glass_edge' ? 'edge' : 'face',
        })),
      )
    }
    return parts
  }, [nodes])
}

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
