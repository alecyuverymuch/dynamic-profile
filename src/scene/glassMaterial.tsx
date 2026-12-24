import { MeshTransmissionMaterial, useFBO } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { explodeShown } from './explodeShown'
import { GlassContext, type TileGlass, type TileMaps, type TileRegion } from './glassContext'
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
 * The frosted icon tiles (GlassTiles): Alec's prototype (spike/tile-crack.ts), the darker
 * second pass. Each tile has a material pair of its own, made by `makeTileGlass`.
 *
 * Face: frosted glass over the scene behind, as the tiles' own capture sees it: the
 * backing, name and dust and the pane's glass in front of them, over the tiles' region
 * only, at TILE_CAPTURE.scale of the canvas (once the glass lifts, the main capture). A
 * faint pale-green `scatter` lifts it off the dark ground. Its roughness map carries the frost
 * (CRACK.frost) everywhere and full roughness on the etched logo, which also glows a
 * little (`glow`). The frost is a blur of the shared capture: each of `samples` reads is
 * offset by a random point in a disc of `blur` times the tile's edge (in CSS pixels,
 * converted per frame), scaled by the square root of the local roughness, so the logo is
 * blurred about twice as far as the rest. `thickness` is in the tile's own half-widths
 * (the shader multiplies it by the mesh's scale); `attenuationDistance` is in world units.
 *
 * Edge: the pane's own edge glass, clear and lit by the hover lamp.
 *
 * Low: no capture to blur. The face is a veil instead: a dark, rough diffuse coat that
 * hides most of what is behind it (`cover`), with the same etched glow.
 */
/**
 * A cracked tile's edges: clear glass (`roughness`), flashing `flash` (a cool white: the
 * pane's mint read as too green on the tiles); the frost returns behind a front `band`
 * half-widths soft.
 */
const CRACK_EDGE = { roughness: 0.04, flash: '#e4eeeb', band: 0.15 }

/** The tiles' capture: this share of the canvas's CSS size (the frost blurs it anyway). */
const TILE_CAPTURE = { scale: 0.5 }

const TILE_GLASS = {
  face: {
    color: '#b0b9b6',
    ior: 1.5,
    thickness: 0.5,
    attenuationColor: '#d4dedb',
    attenuationDistance: 4.5,
    glow: '#e9f4f0',
    glowIntensity: 0.42,
    specularIntensity: 1,
    envMapIntensity: 1.6,
    /** Share of the tile's edge. */
    blur: 0.05,
    samples: 8,
    /** Light the frost scatters back towards the camera whatever is behind: a cool grey. */
    scatter: '#c6d0cd',
    scatterIntensity: 0.03,
  },
  /**
   * A tile's broken edges: the pane's edge glass with the green taken down to a hint (Alec,
   * 2026-12-24: the cracks on the tiles read too green). The pane keeps its own.
   */
  edge: { color: '#d3dcd9', glow: '#33403c', glowIntensity: 1.1 },
  low: { color: '#0c1413', cover: 0.82, curve: 1.2 },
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

/**
 * The tile frost: every read of the captured buffer is moved by a random point in a disc
 * of `radius` (buffer UV) times the square root of the local roughness. Static per
 * pixel, so a still frame is repeatable; the grain is the frost.
 */
function patchFrost(material: THREE.Material, radius: { value: THREE.Vector2 }) {
  extendShader(material, `glass_tile_frost_${TILE_GLASS.face.samples}`, shader => {
    shader.uniforms.frostRadius = radius
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      'return texture2D(buffer, fragCoord.xy);',
      `frostSeed += 1.0;
      float frostAngle = 6.2831853 * rand(frostSeed * 7.0 + 0.5);
      float frostReach = sqrt(rand(frostSeed * 7.0 + 3.5) * roughness);
      return texture2D(buffer, fragCoord.xy + vec2(cos(frostAngle), sin(frostAngle)) * frostReach * frostRadius);`,
      'tile frost',
    )
    // the scatter: a faint lift of the dark ground, lit by nothing in particular
    shader.uniforms.frostScatter = {
      value: new THREE.Color(TILE_GLASS.face.scatter).multiplyScalar(TILE_GLASS.face.scatterIntensity),
    }
    shader.fragmentShader = replaceOnce(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += frostScatter;`,
      'tile scatter',
    )
    shader.fragmentShader = `uniform vec2 frostRadius;\nuniform vec3 frostScatter;\nfloat frostSeed = 0.0;\n` + shader.fragmentShader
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
    // the cracked tile's lamp: lit like any point light, and no work at all while it is off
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
function followEnvironment(scene: THREE.Scene, materials: Iterable<THREE.Material | null>) {
  for (const material of materials as Iterable<THREE.MeshPhysicalMaterial | null>) {
    if (material && material.envMap !== scene.environment) {
      material.envMap = scene.environment
      material.needsUpdate = true
    }
  }
}

type MakeTileGlass = (maps: TileMaps) => TileGlass

type GlassSink = {
  onFace: (m: THREE.Material | null) => void
  onEdge: (m: THREE.Material | null) => void
  onTiles: (make: MakeTileGlass | null) => void
  /** See `GlassMaterials.captureHidden`. */
  captureHidden: Set<THREE.Object3D>
  tileRegion: TileRegion
}

/**
 * Tracks the tile materials a maker has handed out, so the owner can keep their
 * environment attached; a tile's `dispose` takes its pair out again.
 */
function tileGlassSet() {
  const live = new Set<THREE.Material>()
  const track = (face: THREE.MeshPhysicalMaterial, edge: THREE.MeshPhysicalMaterial, glass: Omit<TileGlass, 'face' | 'edge' | 'dispose'>): TileGlass => {
    live.add(face)
    live.add(edge)
    return {
      face,
      edge,
      ...glass,
      dispose: () => {
        live.delete(face)
        live.delete(edge)
        face.dispose()
        edge.dispose()
      },
    }
  }
  return { live, track }
}

/** One tile's broken-edge uniforms (TileGlass.setCrack). */
type CrackUniforms = { clear: { value: number }; front: { value: number }; flash: { value: number } }

const crackUniforms = (): CrackUniforms => ({ clear: { value: 0 }, front: { value: -1 }, flash: { value: 0 } })

/**
 * A tile's edges as they break and mend. Cracked, they are clear (`clear` takes their
 * roughness to CRACK_EDGE.roughness) and flash green (`flash`, added unlit). Mending, the
 * frost returns from the outline inward: behind `front` (distance in from the outline, in
 * half-widths, from the geometry's own tile-space position) both give way to the rest
 * finish, over a soft band `band` wide.
 */
function patchCrack(shader: Shader, crack: CrackUniforms) {
  shader.uniforms.crackClear = crack.clear
  shader.uniforms.crackFront = crack.front
  shader.uniforms.crackFlash = crack.flash
  shader.uniforms.crackFlashColor = { value: new THREE.Color(CRACK_EDGE.flash) }
  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    '#include <common>',
    `#include <common>
    varying vec2 vTileXY;`,
    'crack vertex head',
  )
  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    '#include <begin_vertex>',
    `#include <begin_vertex>
    vTileXY = position.xy;`,
    'crack vertex body',
  )
  shader.fragmentShader =
    `uniform float crackClear;
    uniform float crackFront;
    uniform float crackFlash;
    uniform vec3 crackFlashColor;
    varying vec2 vTileXY;\n` +
    replaceOnce(
      shader.fragmentShader,
      '#include <lights_physical_fragment>',
      `{
        float inFrom = 1.0 - max(abs(vTileXY.x), abs(vTileXY.y));
        float frosted = 1.0 - smoothstep(crackFront - ${CRACK_EDGE.band.toFixed(3)}, crackFront, inFrom);
        roughnessFactor = mix(roughnessFactor, ${CRACK_EDGE.roughness.toFixed(3)}, crackClear * (1.0 - frosted));
        totalEmissiveRadiance += crackFlashColor * crackFlash * (1.0 - frosted);
      }
      #include <lights_physical_fragment>`,
      'crack edge',
    )
}

/** Low tier: scales the premultiplied output, so a tile fades whatever its blending. */
function patchFade(shader: Shader, fade: { value: number }) {
  shader.uniforms.tileFade = fade
  shader.fragmentShader = replaceOnce(
    shader.fragmentShader,
    '#include <dithering_fragment>',
    `#include <dithering_fragment>
    gl_FragColor *= tileFade;`,
    'tile fade',
  )
  shader.fragmentShader = 'uniform float tileFade;\n' + shader.fragmentShader
}

/**
 * The low tier's pair: two plain physical materials and three small textures. No render
 * target and no extra pass; the only per-frame work is keeping the environment attached.
 */
function LowGlass({ onFace, onEdge, onTiles }: GlassSink) {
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
    const makeEdge = (name: string) =>
      new THREE.MeshPhysicalMaterial({
        ...overlay,
        name,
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
    const edge = makeEdge('glass_edge')
    patchEdge(edge, textures.breakup, GLASS_LOW.edge)

    const tiles = tileGlassSet()
    const makeTileGlass: MakeTileGlass = maps => {
      const fade = { value: 1 }
      const tileFace = new THREE.MeshPhysicalMaterial({
        ...overlay,
        name: 'glass_tile_frost',
        // a veil: its own dim light, plus what is behind it, mostly hidden
        color: TILE_GLASS.low.color,
        opacity: TILE_GLASS.low.cover,
        roughness: 1,
        roughnessMap: maps.roughness,
        ior: TILE_GLASS.face.ior,
        specularIntensity: TILE_GLASS.face.specularIntensity,
        specularColor: GLASS.face.color,
        envMapIntensity: TILE_GLASS.face.envMapIntensity,
        emissive: TILE_GLASS.face.glow,
        emissiveMap: maps.glow,
        emissiveIntensity: TILE_GLASS.face.glowIntensity,
      })
      extendShader(tileFace, 'glass_tile_frost_low', shader => {
        patchCurve(shader, TILE_GLASS.low.curve)
        patchFade(shader, fade)
      })
      const crack = crackUniforms()
      const tileEdge = makeEdge('glass_tile_edge')
      tileEdge.specularColor.set(TILE_GLASS.edge.color)
      tileEdge.emissive.set(TILE_GLASS.edge.glow)
      tileEdge.emissiveIntensity = TILE_GLASS.edge.glowIntensity * GLASS_LOW.edge.glow
      patchEdge(tileEdge, textures.breakup, GLASS_LOW.edge)
      extendShader(tileEdge, 'glass_tile_edge_low', shader => {
        patchFade(shader, fade)
        patchCrack(shader, crack)
      })
      return tiles.track(tileFace, tileEdge, {
        setFade: f => void (fade.value = f),
        setSize: () => {},
        setCrack: (clear, front, flash) => {
          crack.clear.value = clear
          crack.front.value = front
          crack.flash.value = flash
        },
      })
    }
    return { textures, face, edge, tiles, makeTileGlass }
  }, [])

  useEffect(() => {
    onFace(glass.face)
    onEdge(glass.edge)
    onTiles(glass.makeTileGlass)
    return () => {
      onFace(null)
      onEdge(null)
      onTiles(null)
    }
  }, [glass, onFace, onEdge, onTiles])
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
    followEnvironment(scene, glass.tiles.live)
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

/** A material built by drei's MeshTransmissionMaterial: its uniforms are properties. */
type Transmissive = THREE.MeshPhysicalMaterial & {
  buffer: THREE.Texture | null
  distortion: number
  temporalDistortion: number
  chromaticAberration: number
  anisotropicBlur: number
}

/** Visibility of each of `captureHidden` before the capture hid it; reused. */
const wasVisible: boolean[] = []

/** The high tier face's normal scale; one face material exists at a time. Eased out in flight. */
const waviness = new THREE.Vector2(GLASS.face.waviness, GLASS.face.waviness)

/**
 * Owns everything that costs frame time: the capture of the backing, name and dust behind
 * the glass; while the tiles are drawn and the glass is at rest, a second, scissored
 * capture of the tiles' region with the pane's glass in it; and the material instances. Rendered only on
 * the high tier, once, by <GlassCapture>.
 */
/** Frames since the glass started moving, for refreshing the tiles' capture every other one. */
let tileFrame = 0

function HighGlass({ onFace, onEdge, onTiles, captureHidden, tileRegion }: GlassSink) {
  const size = useThree(s => s.size)
  const dpr = useThree(s => s.viewport.dpr)
  const scale = Math.min(dpr, BUFFER_MAX_DPR)
  const behind = useFBO(Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale)), {
    samples: 4,
  })
  // the tiles' own view of what is behind them: the scene with the pane's glass, only
  // over the tiles' region (scissored) and at a fraction of the canvas's size
  const tileBehind = useFBO(
    Math.max(1, Math.round(size.width * TILE_CAPTURE.scale)),
    Math.max(1, Math.round(size.height * TILE_CAPTURE.scale)),
    { samples: 0 },
  )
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

  // the tiles' pairs are more instances of drei's transmission material (taken from the
  // face, as drei does not export the class), on the same buffer: no FBO, no pass of their own
  const tiles = useMemo(() => tileGlassSet(), [])
  const makeTileGlass = useMemo<MakeTileGlass | null>(() => {
    if (!face || !edge) return null
    const Transmission = face.constructor as new (samples: number, sampler: boolean) => Transmissive
    const shared = (m: Transmissive) =>
      Object.assign(m, {
        buffer: tileBehind.texture,
        transparent: true,
        premultipliedAlpha: true,
        distortion: 0,
        temporalDistortion: 0,
        chromaticAberration: 0,
        anisotropicBlur: 0,
      })
    return maps => {
      const { face: f } = TILE_GLASS
      const radius = { value: new THREE.Vector2() }
      const tileFace = shared(new Transmission(f.samples, false))
      Object.assign(tileFace, {
        name: 'glass_tile_frost',
        roughness: 1,
        roughnessMap: maps.roughness,
        ior: f.ior,
        thickness: f.thickness,
        attenuationColor: new THREE.Color(f.attenuationColor),
        attenuationDistance: f.attenuationDistance,
        specularIntensity: f.specularIntensity,
        envMapIntensity: f.envMapIntensity,
        emissiveMap: maps.glow,
        emissiveIntensity: f.glowIntensity,
      })
      tileFace.color.set(f.color)
      tileFace.emissive.set(f.glow)
      patchFrost(tileFace, radius)

      const tileEdge = shared(new Transmission(GLASS.edge.samples, false))
      Object.assign(tileEdge, {
        name: 'glass_tile_edge',
        roughness: GLASS.edge.roughness,
        ior: GLASS.edge.ior,
        thickness: GLASS.edge.thickness,
        emissiveIntensity: TILE_GLASS.edge.glowIntensity,
        envMapIntensity: GLASS.edge.envMapIntensity,
      })
      tileEdge.color.set(TILE_GLASS.edge.color)
      tileEdge.emissive.set(TILE_GLASS.edge.glow)
      patchEdge(tileEdge, textures.breakup)
      const crack = crackUniforms()
      extendShader(tileEdge, 'glass_tile_edge', shader => patchCrack(shader, crack))

      return tiles.track(tileFace, tileEdge, {
        setFade: fade => {
          tileFace.opacity = tileEdge.opacity = fade
        },
        setCrack: (clear, front, flash) => {
          crack.clear.value = clear
          crack.front.value = front
          crack.flash.value = flash
        },
        setSize: (x, y) => void radius.value.set(x * f.blur, y * f.blur),
      })
    }
  }, [face, edge, tileBehind.texture, textures, tiles])
  useEffect(() => {
    onTiles(makeTileGlass)
    return () => onTiles(null)
  }, [makeTileGlass, onTiles])

  useEffect(() => {
    if (++captures > 1) console.error('GlassCapture: more than one capture pass is mounted')
    // never below zero, whatever order a hot update unmounts and remounts in
    return () => void (captures = Math.max(0, captures - 1))
  }, [])

  useFrame(({ gl, scene, camera }) => {
    if (!face || !edge) return
    followEnvironment(scene, [face, edge])
    followEnvironment(scene, tiles.live)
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
    // and whatever else reads the buffer, or it would see itself
    let i = 0
    for (const object of captureHidden) {
      wasVisible[i++] = object.visible
      // eslint-disable-next-line react/immutability
      object.visible = false
    }
    gl.setRenderTarget(behind)
    gl.render(scene, camera)
    // eslint-disable-next-line react/immutability
    face.visible = edge.visible = true
    // the tiles' capture: the pane's glass now drawn (reading the first), the tiles not.
    // Whenever a tile is shown, scrolled or not: the tiles stay on screen (and crack)
    // well into the scroll, and their frost should show the glass flying behind them.
    // Small (the tiles' region only) and at reduced resolution. While the glass moves it is
    // refreshed every other frame: the frost blurs it, so the lag does not show, and the
    // scroll keeps its frame budget (measured: about 1 ms a frame at p95 otherwise).
    // eslint-disable-next-line react/immutability
    for (const material of tiles.live) (material as Transmissive).buffer = tileRegion.on ? tileBehind.texture : behind.texture
    const moving = explodeShown.value > 0
    tileFrame = moving ? tileFrame + 1 : 0
    if (tileRegion.on && (!moving || tileFrame % 2 === 1)) {
      const { width: w, height: h } = tileBehind
      const x0 = Math.max(0, Math.floor(tileRegion.x0 * w))
      const y0 = Math.max(0, Math.floor(tileRegion.y0 * h))
      const x1 = Math.min(w, Math.ceil(tileRegion.x1 * w))
      const y1 = Math.min(h, Math.ceil(tileRegion.y1 * h))
      if (x1 > x0 && y1 > y0) {
        // eslint-disable-next-line react/immutability
        tileBehind.scissor.set(x0, y0, x1 - x0, y1 - y0)
        // eslint-disable-next-line react/immutability
        tileBehind.scissorTest = true
        gl.setRenderTarget(tileBehind)
        gl.render(scene, camera)
      }
    }
    gl.setRenderTarget(null)
    i = 0
    // eslint-disable-next-line react/immutability
    for (const object of captureHidden) object.visible = wasVisible[i++]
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
  // a setter stores a function as the state: wrap it, or React would call it
  const [makeTileGlass, setMakeTileGlass] = useState<{ make: MakeTileGlass | null }>({ make: null })
  const onTiles = useCallback((make: MakeTileGlass | null) => setMakeTileGlass({ make }), [])
  const [captureHidden] = useState(() => new Set<THREE.Object3D>())
  const [tileRegion] = useState<TileRegion>(() => ({ on: false, x0: 0, y0: 0, x1: 0, y1: 0 }))
  const shared = useMemo(
    () => ({ face, edge, makeTileGlass: makeTileGlass.make, captureHidden, tileRegion }),
    [face, edge, makeTileGlass, captureHidden, tileRegion],
  )
  const sink = { onFace: setFace, onEdge: setEdge, onTiles, captureHidden, tileRegion }
  return (
    <GlassContext.Provider value={shared}>
      {tier === 'high' && <HighGlass {...sink} />}
      {tier === 'low' && <LowGlass {...sink} />}
      {children}
    </GlassContext.Provider>
  )
}
