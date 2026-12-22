import { readFileSync } from 'node:fs'

type Vec3 = [number, number, number]
type Quat = [number, number, number, number]

export interface ShardNode {
  name: string
  /** Node translation: the shard's centroid, lift included. */
  translation: Vec3
  /** Node rotation quaternion (x, y, z, w): the shard's rest tilt. */
  rotation: Quat
  materialNames: string[]
  /** Bounds of the mesh in the node's own space. */
  localMin: Vec3
  localMax: Vec3
  vertexCount: number
}

export interface Glb {
  bytes: number
  meshNodes: ShardNode[]
  /** Size of the box around every shard, rest transforms applied. */
  worldExtent: Vec3
}

interface GltfJson {
  nodes?: { name?: string; mesh?: number; translation?: Vec3; rotation?: Quat }[]
  meshes: { primitives: { attributes: { POSITION: number }; material?: number }[] }[]
  materials?: { name?: string }[]
  accessors: { count: number; min?: number[]; max?: number[] }[]
}

const GLB_MAGIC = 0x46546c67 // 'glTF'
const JSON_CHUNK = 0x4e4f534a // 'JSON'

function rotate([x, y, z]: Vec3, [qx, qy, qz, qw]: Quat): Vec3 {
  // v + 2w(q × v) + 2 q × (q × v)
  const cx = qy * z - qz * y, cy = qz * x - qx * z, cz = qx * y - qy * x
  return [
    x + 2 * (qw * cx + qy * cz - qz * cy),
    y + 2 * (qw * cy + qz * cx - qx * cz),
    z + 2 * (qw * cz + qx * cy - qy * cx),
  ]
}

/** Reads the JSON chunk of a binary glTF file. The mesh data itself is not decoded. */
export function readGlb(path: string): Glb {
  const buf = readFileSync(path)
  if (buf.readUInt32LE(0) !== GLB_MAGIC) throw new Error(`${path}: not a GLB file`)
  const jsonLength = buf.readUInt32LE(12)
  if (buf.readUInt32LE(16) !== JSON_CHUNK) throw new Error(`${path}: first chunk is not JSON`)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as GltfJson

  const meshNodes: ShardNode[] = []
  const worldMin: Vec3 = [Infinity, Infinity, Infinity]
  const worldMax: Vec3 = [-Infinity, -Infinity, -Infinity]

  for (const node of gltf.nodes ?? []) {
    if (node.mesh === undefined) continue
    const localMin: Vec3 = [Infinity, Infinity, Infinity]
    const localMax: Vec3 = [-Infinity, -Infinity, -Infinity]
    const materialNames: string[] = []
    let vertexCount = 0
    for (const prim of gltf.meshes[node.mesh].primitives) {
      const acc = gltf.accessors[prim.attributes.POSITION]
      if (!acc.min || !acc.max) throw new Error(`${path}: POSITION accessor has no bounds`)
      vertexCount += acc.count
      for (let i = 0; i < 3; i++) {
        localMin[i] = Math.min(localMin[i], acc.min[i])
        localMax[i] = Math.max(localMax[i], acc.max[i])
      }
      if (prim.material !== undefined) materialNames.push(gltf.materials?.[prim.material]?.name ?? '')
    }
    const translation: Vec3 = node.translation ?? [0, 0, 0]
    const rotation: Quat = node.rotation ?? [0, 0, 0, 1]
    // The eight corners of the local box, carried into the pane's space.
    for (let c = 0; c < 8; c++) {
      const corner: Vec3 = [c & 1 ? localMax[0] : localMin[0], c & 2 ? localMax[1] : localMin[1], c & 4 ? localMax[2] : localMin[2]]
      const p = rotate(corner, rotation)
      for (let i = 0; i < 3; i++) {
        worldMin[i] = Math.min(worldMin[i], p[i] + translation[i])
        worldMax[i] = Math.max(worldMax[i], p[i] + translation[i])
      }
    }
    meshNodes.push({ name: node.name ?? '', translation, rotation, materialNames, localMin, localMax, vertexCount })
  }

  return {
    bytes: buf.length,
    meshNodes,
    worldExtent: [worldMax[0] - worldMin[0], worldMax[1] - worldMin[1], worldMax[2] - worldMin[2]],
  }
}
