import { use, useMemo } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Tier } from '../state/store'
import { seededRandom } from './random'

/** The glass model: where each tier's GLB is, and its shards' rest poses and geometry. */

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
