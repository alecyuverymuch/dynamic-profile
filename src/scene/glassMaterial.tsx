import { MeshTransmissionMaterial, useFBO } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import type { Tier } from '../state/store'
import { drawGrime, drawWaves } from './glassTextures'

/**
 * Glass values. `thickness` is the virtual depth the refracted ray travels before the
 * scene behind is sampled, so it sets how far the name is bent and offset. The face
 * colour is the tint a constant-thickness pane would get from absorption
 * (attenuation colour #bfe6d6 at the prototype's thickness-to-distance ratio), applied
 * as a plain multiply because per-pixel absorption costs frame time for the same result.
 */
export const GLASS = {
  face: {
    color: '#e4f5ee',
    roughness: 0.5,
    ior: 1.52,
    thickness: 16,
    specularIntensity: 1,
    envMapIntensity: 1.6,
    waviness: 0.006,
    samples: 2,
  },
  edge: {
    color: '#e9fff6',
    roughness: 0.28,
    transmission: 0.55,
    ior: 1.52,
    thickness: 1,
    emissive: '#8fb3a6',
    emissiveIntensity: 0.1,
    envMapIntensity: 3,
    samples: 1,
  },
}

/** The scene behind the glass is captured at most at this pixel ratio. */
const BUFFER_MAX_DPR = 1.5

/** Keeps a declared material out of its parent: it is shared by reference instead. */
const detached = () => () => {}

export interface GlassMaterials {
  face: THREE.Material | null
  edge: THREE.Material | null
  /** Render once inside the Canvas: declares the two materials. */
  source: ReactNode
}

/**
 * One face material, one edge material and one capture of the scene behind the glass,
 * shared by every shard. The capture is a single extra render of the backing, name and
 * dust per frame, so transmission cost does not grow with the shard count.
 * Materials are null until `source` has mounted. Only the high tier is built so far.
 */
export function useGlassMaterials(tier: Tier): GlassMaterials {
  const size = useThree(s => s.size)
  const dpr = useThree(s => s.viewport.dpr)
  const scale = Math.min(dpr, BUFFER_MAX_DPR)
  const behind = useFBO(Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale)), {
    samples: 4,
  })
  const grime = useMemo(() => drawGrime(), [])
  useEffect(() => () => grime.dispose(), [grime])
  const waves = useMemo(() => drawWaves(), [])
  useEffect(() => () => waves.dispose(), [waves])
  const waviness = useMemo(() => new THREE.Vector2(GLASS.face.waviness, GLASS.face.waviness), [])

  const [face, setFace] = useState<THREE.Material | null>(null)
  const [edge, setEdge] = useState<THREE.Material | null>(null)

  useFrame(({ gl, scene, camera }) => {
    if (!face || !edge) return
    // envMapIntensity only applies to a material's own envMap, not to scene.environment
    for (const material of [face, edge] as THREE.MeshPhysicalMaterial[]) {
      if (material.envMap !== scene.environment) {
        material.envMap = scene.environment
        material.needsUpdate = true
      }
    }
    const toneMapping = gl.toneMapping
    gl.toneMapping = THREE.NoToneMapping
    face.visible = edge.visible = false
    gl.setRenderTarget(behind)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    face.visible = edge.visible = true
    gl.toneMapping = toneMapping
  }, -1)

  const source =
    tier === 'high' ? (
      <>
        <MeshTransmissionMaterial
          ref={setFace as never}
          attach={detached}
          name="glass_face"
          buffer={behind.texture}
          resolution={1}
          samples={GLASS.face.samples}
          transmission={1}
          color={GLASS.face.color}
          roughness={GLASS.face.roughness}
          roughnessMap={grime}
          ior={GLASS.face.ior}
          thickness={GLASS.face.thickness}
          specularIntensity={GLASS.face.specularIntensity}
          envMapIntensity={GLASS.face.envMapIntensity}
          normalMap={waves}
          normalScale={waviness}
          distortion={0}
          temporalDistortion={0}
          chromaticAberration={0}
          anisotropicBlur={0}
        />
        <MeshTransmissionMaterial
          ref={setEdge as never}
          attach={detached}
          name="glass_edge"
          buffer={behind.texture}
          resolution={1}
          samples={GLASS.edge.samples}
          transmission={GLASS.edge.transmission}
          color={GLASS.edge.color}
          roughness={GLASS.edge.roughness}
          ior={GLASS.edge.ior}
          thickness={GLASS.edge.thickness}
          emissive={GLASS.edge.emissive}
          emissiveIntensity={GLASS.edge.emissiveIntensity}
          envMapIntensity={GLASS.edge.envMapIntensity}
          distortion={0}
          temporalDistortion={0}
          chromaticAberration={0}
          anisotropicBlur={0}
        />
      </>
    ) : null

  return { face: tier === 'high' ? face : null, edge: tier === 'high' ? edge : null, source }
}
