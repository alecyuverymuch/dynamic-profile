import { MeshTransmissionMaterial, useFBO } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { GlassContext } from './glassContext'
import { drawBend, drawEdgeBreakup, drawGrime, drawWaves } from './glassTextures'

/**
 * Glass values.
 *
 * Face: `thickness` is the virtual depth the refracted ray travels before the scene behind
 * is sampled, so it scales every offset of the name. `bend` tilts the refracting normal by
 * a slow, tileable slope map (the pane's uneven thickness), which curves letter edges
 * inside a shard; `wedge` adds one constant slope per shard (each piece is a slightly
 * different wedge), which breaks the letters at the cracks. Neither touches the reflecting
 * normal: that is `waviness`, kept small so strip reflections wobble without shredding.
 * The face colour is the tint a constant-thickness pane gets from absorption.
 *
 * Edge: fully transmissive, so there is no diffuse lobe to light every crack evenly. An
 * edge is dark unless its normal throws a light or a strip of the room at the camera;
 * `breakup` varies roughness along the fracture so glints start and stop, and `glow` is
 * the green light a thick fracture face leaks, gated by the same map and by the key light.
 */
export const GLASS = {
  face: {
    color: '#e4f5ee',
    roughness: 0.5,
    ior: 1.52,
    thickness: 16,
    specularIntensity: 1,
    envMapIntensity: 1.6,
    waviness: 0.014,
    bend: 0.4,
    /** Pane units covered by one tile of the bend map. */
    bendTile: 48,
    wedge: 0.085,
    samples: 2,
  },
  edge: {
    color: '#a9dcc6',
    roughness: 0.55,
    ior: 1.52,
    thickness: 2.5,
    envMapIntensity: 3.4,
    glow: '#2f7a5e',
    glowIntensity: 1.6,
    /** Pane units covered by one tile of the breakup map. */
    breakupTile: 23,
    samples: 1,
  },
}

export { useGlassMaterials, type GlassMaterials } from './glassContext'

/** The scene behind the glass is captured at most at this pixel ratio. */
const BUFFER_MAX_DPR = 1.5

/** Keeps a declared material out of its parent: it is shared by reference instead. */
const detached = () => () => {}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]

/** Runs `patch` after the material's own shader setup, under its own program cache key. */
function extendShader(material: THREE.Material, key: string, patch: (shader: Shader) => void) {
  if (material.userData.glassPatch === key) return
  material.userData.glassPatch = key
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    patch(shader)
  }
  material.customProgramCacheKey = () => key
  material.needsUpdate = true
}

function replaceOnce(source: string, find: string | RegExp, replacement: string, what: string): string {
  const next = source.replace(find, replacement)
  if (next === source) throw new Error(`glass shader: could not patch ${what}`)
  return next
}

/** Pane-space UVs (and the per-shard wedge) for the fragment stage. */
function patchVertex(shader: Shader, wedge: boolean) {
  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    '#include <common>',
    `#include <common>
    varying vec2 vPaneUv;
    ${wedge ? 'attribute vec2 shardWedge;\nvarying vec2 vShardWedge;' : ''}`,
    'vertex head',
  )
  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    '#include <begin_vertex>',
    `#include <begin_vertex>
    vPaneUv = uv;
    ${wedge ? 'vShardWedge = shardWedge;' : ''}`,
    'vertex body',
  )
}

/**
 * Replaces the transmission material's procedural-noise distortion (four octaves of
 * simplex noise, three times per pixel) with one read of a slope map plus the shard's
 * own wedge. `distortion` still scales it.
 */
function patchFace(material: THREE.Material, bend: THREE.Texture) {
  extendShader(material, 'glass_face_bend', shader => {
    shader.uniforms.bendMap = { value: bend }
    shader.uniforms.bendScale = { value: 1 / GLASS.face.bendTile }
    shader.uniforms.wedgeStrength = { value: GLASS.face.wedge }
    patchVertex(shader, true)
    shader.fragmentShader =
      `uniform sampler2D bendMap;
      uniform float bendScale;
      uniform float wedgeStrength;
      varying vec2 vPaneUv;
      varying vec2 vShardWedge;\n` +
      replaceOnce(
        shader.fragmentShader,
        /if \(distortion > 0\.0\) \{[^}]*\}/,
        `distortionNormal = vec3(
          distortion * (texture2D(bendMap, vPaneUv * bendScale).rg * 2.0 - 1.0) + wedgeStrength * vShardWedge,
          0.0);`,
        'face distortion',
      )
  })
}

/**
 * Edge breakup: roughness and the green leak vary along each fracture face, and the leak
 * follows the key light, so no crack is lit the same from end to end.
 */
function patchEdge(material: THREE.Material, breakup: THREE.Texture) {
  extendShader(material, 'glass_edge_breakup', shader => {
    shader.uniforms.breakupMap = { value: breakup }
    shader.uniforms.breakupScale = { value: 1 / GLASS.edge.breakupTile }
    patchVertex(shader, false)
    shader.fragmentShader =
      `uniform sampler2D breakupMap;
      uniform float breakupScale;
      varying vec2 vPaneUv;\n` + shader.fragmentShader
    // r: 0 on glassy-smooth stretches, 1 on rough, hackly ones
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec4 breakup = texture2D(breakupMap, vPaneUv * breakupScale);
      roughnessFactor *= mix(0.1, 1.0, breakup.r);`,
      'edge roughness',
    )
    // g: where the fracture face is deep enough to leak green; lit by the first point light
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float leak = smoothstep(0.6, 0.9, breakup.g);
        #if NUM_POINT_LIGHTS > 0
          vec3 toLight = pointLights[0].position + vViewPosition;
          float facing = max(dot(normalize(toLight), normal), 0.0);
          leak *= facing * facing * 3600.0 / max(dot(toLight, toLight), 1.0);
        #endif
        totalEmissiveRadiance *= leak;
      }`,
      'edge leak',
    )
  })
}

let captures = 0

/**
 * Owns everything that costs frame time: the one capture target, the one extra render of
 * the backing, name and dust per frame, and the two material instances. Rendered only on
 * the high tier, once, by <GlassCapture>.
 */
function HighGlass({
  onFace,
  onEdge,
}: {
  onFace: (m: THREE.Material | null) => void
  onEdge: (m: THREE.Material | null) => void
}) {
  const size = useThree(s => s.size)
  const dpr = useThree(s => s.viewport.dpr)
  const scale = Math.min(dpr, BUFFER_MAX_DPR)
  const behind = useFBO(Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale)), {
    samples: 4,
  })
  const textures = useMemo(
    () => ({ grime: drawGrime(), waves: drawWaves(), bend: drawBend(), breakup: drawEdgeBreakup() }),
    [],
  )
  useEffect(() => () => Object.values(textures).forEach(t => t.dispose()), [textures])
  const waviness = useMemo(() => new THREE.Vector2(GLASS.face.waviness, GLASS.face.waviness), [])

  const [face, setFace] = useState<THREE.Material | null>(null)
  const [edge, setEdge] = useState<THREE.Material | null>(null)
  const faceRef = useCallback(
    (m: THREE.Material | null) => {
      if (m) patchFace(m, textures.bend)
      setFace(m)
      onFace(m)
    },
    [onFace, textures],
  )
  const edgeRef = useCallback(
    (m: THREE.Material | null) => {
      if (m) patchEdge(m, textures.breakup)
      setEdge(m)
      onEdge(m)
    },
    [onEdge, textures],
  )

  useEffect(() => {
    if (++captures > 1) console.error('GlassCapture: more than one capture pass is mounted')
    return () => void captures--
  }, [])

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

  return (
    <>
      <MeshTransmissionMaterial
        ref={faceRef as never}
        attach={detached}
        name="glass_face"
        buffer={behind.texture}
        resolution={1}
        samples={GLASS.face.samples}
        transmission={1}
        color={GLASS.face.color}
        roughness={GLASS.face.roughness}
        roughnessMap={textures.grime}
        ior={GLASS.face.ior}
        thickness={GLASS.face.thickness}
        specularIntensity={GLASS.face.specularIntensity}
        envMapIntensity={GLASS.face.envMapIntensity}
        normalMap={textures.waves}
        normalScale={waviness}
        distortion={GLASS.face.bend}
        temporalDistortion={0}
        chromaticAberration={0}
        anisotropicBlur={0}
      />
      <MeshTransmissionMaterial
        ref={edgeRef as never}
        attach={detached}
        name="glass_edge"
        buffer={behind.texture}
        resolution={1}
        samples={GLASS.edge.samples}
        transmission={1}
        color={GLASS.edge.color}
        roughness={GLASS.edge.roughness}
        ior={GLASS.edge.ior}
        thickness={GLASS.edge.thickness}
        emissive={GLASS.edge.glow}
        emissiveIntensity={GLASS.edge.glowIntensity}
        envMapIntensity={GLASS.edge.envMapIntensity}
        distortion={0}
        temporalDistortion={0}
        chromaticAberration={0}
        anisotropicBlur={0}
      />
    </>
  )
}

/**
 * The single owner of the glass: mount once inside the Canvas, around everything that
 * uses glass. It builds the materials and the shared transmission buffer on the high tier
 * and nothing on the others. Components below it get the materials from
 * `useGlassMaterials`, which only reads.
 */
export function GlassCapture({ children }: { children?: ReactNode }) {
  if (useContext(GlassContext)) throw new Error('GlassCapture is already mounted above this one')
  const tier = useStore(s => s.tier)
  const [face, setFace] = useState<THREE.Material | null>(null)
  const [edge, setEdge] = useState<THREE.Material | null>(null)
  const shared = useMemo(() => ({ face, edge }), [face, edge])
  return (
    <GlassContext.Provider value={shared}>
      {tier === 'high' && <HighGlass onFace={setFace} onEdge={setEdge} />}
      {children}
    </GlassContext.Provider>
  )
}
