import { MeshTransmissionMaterial, useFBO } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { explodeShown } from './explodeShown'
import { GlassContext } from './glassContext'
import { hoverLamp } from './hoverLamp'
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
const GLASS = {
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

/**
 * The low tier: the same glass with the expensive part taken out. Nothing is refracted,
 * so there is no capture of the scene behind and no blur sampling; each piece is a clear
 * coat laid over what is under it. Roughness, index, environment strength and the edge
 * glow are the high tier's, so both read as the same material.
 *
 * Only what a surface throws back is drawn (the diffuse colour is black: clear glass has
 * none), added on top of the scene behind, which `absorb` dims. The high tier's face and
 * edge colours are used as the colour of the reflections.
 *
 * `curve`: there is no effect chain on this tier, so the reflection is added to pixels
 * that are already tone mapped and encoded, where a little light counts for far more
 * than it does in linear space, and the pane turns milky. Raising the encoded reflection
 * to this power puts faint reflections back where the high tier has them and leaves the
 * bright ones alone.
 *
 * Edge: `smoothest` is the roughness multiplier on the glassiest stretches, as on the
 * high tier; `glow` scales the green leak, which flat facets facing the key light would
 * otherwise show at full strength along their whole length.
 */
const GLASS_LOW = {
  face: { absorb: 0.1, curve: 1.2 },
  edge: { absorb: 0.45, curve: 1.25, smoothest: 0.1, glow: 0.55 },
}

/**
 * How the glass changes once it is in flight. At rest the pane is uneven: the face bends
 * and wedges what is seen through it, its grime and reflections vary, and the edges'
 * finish varies along the fracture. On a piece turning in the air that
 * reads as bent foil, not a slab. So, as the pieces lift (`explodeShown` 0 to `over`),
 * the face's bend, wedge and wobble fade out, the grime gives way to a clear finish, and
 * the edges take one even finish instead of the breakup map: rigid, flat, with clean
 * glints. (Shading the edges facet by facet was tried: the fracture faces are finely
 * triangulated, and it read as low-poly.) All of it is uniforms; nothing recompiles.
 */
const GLASS_FLIGHT = {
  over: [0, 0.18] as const,
  /** In flight, the edge's roughness multiplier everywhere (at rest it runs 0.1 to 1 along the breakup map). */
  edgeRoughness: 0.2,
  /** In flight, the green leak everywhere on the edge (at rest 0 or 1 along the breakup map). */
  edgeLeak: 0.15,
  /** In flight, the face's roughness everywhere (at rest 0.5 times the grime map). */
  faceRoughness: 0.12,
}

/** 0 at rest, 1 once the pieces are in flight. */
function inFlight(progress: number): number {
  const [from, to] = GLASS_FLIGHT.over
  const x = Math.min(1, Math.max(0, (progress - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

/** Uniforms shared by every glass shader, written once per frame by <GlassCapture>. */
const flight = {
  wedge: { value: GLASS.face.wedge },
  /** `inFlight` of the drawn explosion. */
  amount: { value: 0 },
}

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
    shader.uniforms.wedgeStrength = flight.wedge
    shader.uniforms.glassInFlight = flight.amount
    patchVertex(shader, true)
    // in flight the grime gives way to one clear finish: magnified on a piece close to the
    // camera, it reads as clouds in the glass
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, ${GLASS_FLIGHT.faceRoughness.toFixed(3)}, glassInFlight);`,
      'face roughness',
    )
    shader.fragmentShader =
      `uniform sampler2D bendMap;
      uniform float bendScale;
      uniform float wedgeStrength;
      uniform float glassInFlight;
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

/** Low tier: bends the encoded output, see GLASS_LOW `curve`. */
function patchCurve(shader: Shader, curve: number) {
  shader.fragmentShader = replaceOnce(
    shader.fragmentShader,
    '#include <colorspace_fragment>',
    `#include <colorspace_fragment>
    gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(${curve.toFixed(3)}));`,
    'output curve',
  )
}

/**
 * Edge breakup: roughness and the green leak vary along each fracture face, and the leak
 * follows the key light, so no crack is lit the same from end to end. `curve` is for the
 * low tier only.
 */
function patchEdge(material: THREE.Material, breakup: THREE.Texture, low?: { curve: number; smoothest: number }) {
  extendShader(material, low ? 'glass_edge_breakup_low' : 'glass_edge_breakup', shader => {
    if (low) patchCurve(shader, low.curve)
    shader.uniforms.breakupMap = { value: breakup }
    shader.uniforms.breakupScale = { value: 1 / GLASS.edge.breakupTile }
    shader.uniforms.hoverLampPosition = hoverLamp.position
    shader.uniforms.hoverLampColor = hoverLamp.color
    shader.uniforms.hoverLampReach = hoverLamp.reach
    shader.uniforms.glassInFlight = flight.amount
    patchVertex(shader, false)
    shader.fragmentShader =
      `uniform sampler2D breakupMap;
      uniform float glassInFlight;
      uniform float breakupScale;
      uniform vec3 hoverLampPosition;
      uniform vec3 hoverLampColor;
      uniform float hoverLampReach;
      varying vec2 vPaneUv;\n` + shader.fragmentShader
    // the hover border's lamp: lit like any point light, and no work at all while it is off
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>
      #if NUM_POINT_LIGHTS > 0
        if (hoverLampReach > 0.0) {
          PointLight hoverLamp = PointLight(hoverLampPosition, hoverLampColor, hoverLampReach, 2.0);
          IncidentLight hoverLight;
          getPointLightInfo(hoverLamp, geometryPosition, hoverLight);
          RE_Direct(hoverLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }
      #endif`,
      'edge hover lamp',
    )
    // r: 0 on glassy-smooth stretches, 1 on rough, hackly ones
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec4 breakup = texture2D(breakupMap, vPaneUv * breakupScale);
      // in flight a fracture face can turn to show its whole width, where the breakup
      // would read as crumpled foil: it gives way to one even finish
      roughnessFactor *= mix(mix(${(low?.smoothest ?? 0.1).toFixed(3)}, 1.0, breakup.r), ${GLASS_FLIGHT.edgeRoughness.toFixed(3)}, glassInFlight);`,
      'edge roughness',
    )
    // g: where the fracture face is deep enough to leak green; lit by the first point light
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float leak = mix(smoothstep(0.6, 0.9, breakup.g), ${GLASS_FLIGHT.edgeLeak.toFixed(3)}, glassInFlight);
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

/** envMapIntensity only applies to a material's own envMap, not to scene.environment. */
function followEnvironment(scene: THREE.Scene, materials: (THREE.Material | null)[]) {
  for (const material of materials as THREE.MeshPhysicalMaterial[]) {
    if (material && material.envMap !== scene.environment) {
      material.envMap = scene.environment
      material.needsUpdate = true
    }
  }
}

type GlassSink = {
  onFace: (m: THREE.Material | null) => void
  onEdge: (m: THREE.Material | null) => void
}

/**
 * The low tier's pair: two plain physical materials and three small textures. No render
 * target and no extra pass; the only per-frame work is keeping the environment attached.
 */
function LowGlass({ onFace, onEdge }: GlassSink) {
  const glass = useMemo(() => {
    const textures = { grime: drawGrime(), waves: drawWaves(), breakup: drawEdgeBreakup() }
    // reflection + behind * (1 - absorb): alpha dims what is behind but not the reflection
    const overlay = {
      color: '#000000',
      metalness: 0,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
      dithering: true,
    } as const
    const face = new THREE.MeshPhysicalMaterial({
      ...overlay,
      name: 'glass_face',
      opacity: GLASS_LOW.face.absorb,
      roughness: GLASS.face.roughness,
      roughnessMap: textures.grime,
      ior: GLASS.face.ior,
      specularIntensity: GLASS.face.specularIntensity,
      specularColor: GLASS.face.color,
      envMapIntensity: GLASS.face.envMapIntensity,
      normalMap: textures.waves,
      normalScale: new THREE.Vector2(GLASS.face.waviness, GLASS.face.waviness),
    })
    extendShader(face, 'glass_face_low', shader => patchCurve(shader, GLASS_LOW.face.curve))
    const edge = new THREE.MeshPhysicalMaterial({
      ...overlay,
      name: 'glass_edge',
      // One normal per facet. The model's edge normals swing from the face's to the
      // fracture's across each strip; with only a reflection to show, and this model's
      // long segments, that reads as a twisted rope.
      flatShading: true,
      opacity: GLASS_LOW.edge.absorb,
      roughness: GLASS.edge.roughness,
      ior: GLASS.edge.ior,
      specularColor: GLASS.edge.color,
      emissive: GLASS.edge.glow,
      emissiveIntensity: GLASS.edge.glowIntensity * GLASS_LOW.edge.glow,
      envMapIntensity: GLASS.edge.envMapIntensity,
    })
    patchEdge(edge, textures.breakup, GLASS_LOW.edge)
    return { textures, face, edge }
  }, [])

  useEffect(() => {
    onFace(glass.face)
    onEdge(glass.edge)
    return () => {
      onFace(null)
      onEdge(null)
    }
  }, [glass, onFace, onEdge])
  useEffect(
    () => () => {
      glass.face.dispose()
      glass.edge.dispose()
      Object.values(glass.textures).forEach(t => t.dispose())
    },
    [glass],
  )

  useFrame(({ scene }) => {
    followEnvironment(scene, [glass.face, glass.edge])
    const f = inFlight(explodeShown.value)
    flight.amount.value = f
    glass.face.normalScale.setScalar(GLASS.face.waviness * (1 - f))
  }, -1)
  return null
}

let captures = 0

/** The face's bend (drei maps the `distortion` property onto its uniform). */
function setBend(face: THREE.Material, value: number) {
  ;(face as THREE.Material & { distortion: number }).distortion = value
}

/** The high tier face's normal scale; one face material exists at a time. Eased out in flight. */
const waviness = new THREE.Vector2(GLASS.face.waviness, GLASS.face.waviness)

/**
 * Owns everything that costs frame time: the one capture target, the one extra render of
 * the backing, name and dust per frame, and the two material instances. Rendered only on
 * the high tier, once, by <GlassCapture>.
 */
function HighGlass({ onFace, onEdge }: GlassSink) {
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
    // never below zero, whatever order a hot update unmounts and remounts in
    return () => void (captures = Math.max(0, captures - 1))
  }, [])

  useFrame(({ gl, scene, camera }) => {
    if (!face || !edge) return
    followEnvironment(scene, [face, edge])
    const f = inFlight(explodeShown.value)
    flight.amount.value = f
    flight.wedge.value = GLASS.face.wedge * (1 - f)
    setBend(face, GLASS.face.bend * (1 - f))
    waviness.setScalar(GLASS.face.waviness * (1 - f))
    // the explosion is complete: no glass is drawn, so nothing reads the capture
    if (explodeShown.value >= 1) return
    // three.js objects are mutated in the frame loop by design; React never reads `visible`.
    // (No tone mapping to switch off: three applies it only when drawing to the screen.)
    // eslint-disable-next-line react/immutability
    face.visible = edge.visible = false
    gl.setRenderTarget(behind)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    // eslint-disable-next-line react/immutability
    face.visible = edge.visible = true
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
 * uses glass. On the high tier it builds the materials and the shared transmission buffer;
 * on the low tier two plain materials and no buffer; on `none`, nothing. Components below
 * it get the materials from `useGlassMaterials`, which only reads.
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
      {tier === 'low' && <LowGlass onFace={setFace} onEdge={setEdge} />}
      {children}
    </GlassContext.Provider>
  )
}
