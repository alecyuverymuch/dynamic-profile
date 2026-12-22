import { useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { useStore } from '../state/store'
import { useGlassMaterials } from './glassMaterial'

export const SHARDS_URL = `${import.meta.env.BASE_URL}models/shards.glb`

export type ShardRest = { name: string; position: [number, number, number]; rotation: [number, number, number] }

type ShardPart = { geometry: THREE.BufferGeometry; kind: 'face' | 'edge' }

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true

/** Plain, uncompressed GLB, so the bare loader is enough: no decoder is bundled or fetched. */
function useShardNodes(url: string): THREE.Object3D[] {
  const { scene } = useLoader(GLTFLoader, url)
  return useMemo(() => scene.children.filter(o => /^shard_\d{3}$/.test(o.name)), [scene])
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

/** Geometry of each shard, split into the flat faces and the fracture edges. */
function useShardParts(url: string): Map<string, ShardPart[]> {
  const nodes = useShardNodes(url)
  return useMemo(() => {
    const parts = new Map<string, ShardPart[]>()
    for (const node of nodes) {
      const meshes = isMesh(node) ? [node] : node.children.filter(isMesh)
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

/** Every shard at its rest transform, all sharing one face and one edge material. */
export function Shards({ rest }: { rest: ShardRest[] }) {
  const tier = useStore(s => s.tier)
  const { face, edge, source } = useGlassMaterials(tier)
  const parts = useShardParts(SHARDS_URL)

  return (
    <group name="shards">
      {source}
      {face &&
        edge &&
        rest.map(shard => (
          <group key={shard.name} name={shard.name} position={shard.position} rotation={shard.rotation}>
            {parts.get(shard.name)?.map((part, i) => (
              <mesh key={i} geometry={part.geometry} material={part.kind === 'edge' ? edge : face} />
            ))}
          </group>
        ))}
    </group>
  )
}
