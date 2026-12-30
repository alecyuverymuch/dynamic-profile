import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState, type JSX } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import {
  CROSSFADE_SECONDS,
  descentFade,
  pickStart,
  pickTerrain,
  SETTLE_SECONDS,
  stepPoint,
  TRAIL_SECONDS,
  type Terrain,
} from './descent'
import { explodeShown } from './explodeShown'
import { useGlassMaterials } from './glassContext'
import { seededRandom } from './random'

/**
 * The Descent: faint contour lines of a slowly changing landscape behind the sections,
 * and one dim point walking downhill to a low spot. Drawn only once the glass has all
 * but cleared (`descentFade`); invisible, it costs nothing.
 *
 * Both layers are drawn straight in clip space, first among the transparent objects and
 * without a depth test: over the backing, under the tiles. Mount it under <GlassCapture>:
 * it keeps itself out of the glass's captures of the scene. They add light (colour times
 * alpha, blended One/One for the lines, by max for the point), so the two tiers come out
 * alike: on either, the near-black ground plus the added light is what gets tone mapped.
 *
 * During a change of terrain the shader draws both: the old contours fade out while the
 * new ones fade in, so no well slides across the screen. The point follows the new
 * terrain only; its old trail fades with the old terrain.
 */

const QUERY = new URLSearchParams(import.meta.env.DEV ? window.location.search : '')
/** DEV only: `?descentSeed=N` fixes the first terrain. */
const FIRST_SEED = Number(QUERY.get('descentSeed')) || null
/** DEV only: `?descent=0` hides the layer, for the cost check. */
const HIDDEN = QUERY.get('descent') === '0'

const SLOTS = 8
/** The glass green, as the brief gives it, and the lines' alpha at full fade. */
const LINE = { color: [190 / 255, 220 / 255, 210 / 255] as const, alpha: 0.12 }
/** Height between contour levels. */
const SPACING = 0.12
/** On-screen gap between rings, in CSS pixels, below which lines are gone, and above which they are whole. */
const RING_GAP = { gone: 10, full: 18 }
/** Line width in CSS pixels. */
const LINE_WIDTH = 1
/**
 * The point: its colour at the brightest, as linear light. Bloom (Effects.tsx) starts at a
 * luminance of 0.92; this peaks near 0.18, and the max blend keeps trail and head from
 * adding up.
 */
const POINT_LEVEL = 0.22
const POINT = {
  color: [LINE.color[0] * POINT_LEVEL, LINE.color[1] * POINT_LEVEL, LINE.color[2] * POINT_LEVEL] as const,
  /** Sizes in CSS pixels. */
  head: 5,
  trail: 2.2,
  /** The newest trail dot's brightness, as a share of the head's. */
  trailPeak: 0.4,
}

/** Slower than this (screen heights a second), the point counts as still. */
const STILL_SPEED = 0.002
/** No descent runs longer than this. */
const MAX_DESCENT_SECONDS = 20
/** Trail samples are taken at most this often. */
const SAMPLE_SECONDS = 1 / 30
const TRAIL_CAPACITY = Math.ceil(TRAIL_SECONDS / SAMPLE_SECONDS) + 4
/** A resize this large in height re-picks; less is a phone's toolbar coming and going. */
const RESIZE_HEIGHT = 0.15

/** Park-Miller gives near-zero first values for small seeds: spread any seed over its range. */
function largeSeed(n: number): number {
  const m = 2147483647
  return 1 + (((Math.floor(n) * 2654435761 + 104729) % (m - 2)) + (m - 2)) % (m - 2)
}

const CONTOUR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = vec2(uv.x, 1. - uv.y);
    gl_Position = vec4(position.xy, 0., 1.);
  }
`

const CONTOUR_FRAGMENT = /* glsl */ `
  uniform vec4 uOld[${SLOTS}];
  uniform vec4 uNew[${SLOTS}];
  uniform float uMix;
  uniform float uFade;
  uniform float uAspect;
  uniform float uDpr;
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vUv;

  // the same Gaussian wells as height() in descent.ts
  float well(vec4 w, vec2 p) {
    vec2 d = vec2((p.x - w.x) * uAspect, p.y - w.y);
    return -w.z * exp(-dot(d, d) / (w.w * w.w));
  }

  // 1 on a contour line, 0 between; levels sit half a spacing off zero, so the flat
  // ground far from every well is not itself a line
  float contour(float h) {
    float f = h / ${SPACING.toFixed(4)};
    float w = max(fwidth(f), 1e-6);
    float px = abs(fract(f) - .5) / w;
    float half_ = .5 * ${LINE_WIDTH.toFixed(2)} * uDpr;
    float line = 1. - smoothstep(half_ - .5, half_ + .5, px);
    // where rings crowd closer than about ${RING_GAP.gone}-${RING_GAP.full} CSS px (the steep sides of
    // a deep well), let them go: the well's middle is then a soft dark area, not a bullseye
    float gap = 1. / (w * uDpr);
    return line * smoothstep(${RING_GAP.gone.toFixed(1)}, ${RING_GAP.full.toFixed(1)}, gap);
  }

  void main() {
    float hNew = 0.;
    for (int i = 0; i < ${SLOTS}; i++) hNew += well(uNew[i], vUv);
    float lines = contour(hNew) * uMix;
    // the old terrain only during a change (the same branch for every pixel)
    if (uMix < 1.) {
      float hOld = 0.;
      for (int i = 0; i < ${SLOTS}; i++) hOld += well(uOld[i], vUv);
      lines += contour(hOld) * (1. - uMix);
    }
    float a = uAlpha * uFade * lines;
    gl_FragColor = vec4(uColor * a, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** position: x, y (screen-normalised, y down) and the time the sample was taken. */
const POINT_VERTEX = /* glsl */ `
  attribute float aKind;
  uniform float uNow;
  uniform float uMix;
  uniform float uFade;
  uniform float uDpr;
  varying float vAlpha;
  void main() {
    // 0: trail, 1: head, of the current descent; 2 and 3: of the one fading out
    bool old = aKind > 1.5;
    bool head = mod(aKind, 2.) > .5;
    float life = head ? 1. : clamp(1. - (uNow - position.z) / ${TRAIL_SECONDS.toFixed(2)}, 0., 1.);
    float set = old ? 1. - uMix : uMix;
    vAlpha = (head ? 1. : ${POINT.trailPeak.toFixed(2)} * life * life) * set * uFade;
    gl_Position = vec4(position.x * 2. - 1., 1. - position.y * 2., 0., 1.);
    gl_PointSize = vAlpha > .002 ? (head ? ${POINT.head.toFixed(1)} : ${POINT.trail.toFixed(1)} * (.6 + .4 * life)) * uDpr : 0.;
  }
`

const POINT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.;
    float a = vAlpha * (1. - smoothstep(.2, 1., d));
    gl_FragColor = vec4(uColor * a, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

type Point = { x: number; y: number }

/** Copies a terrain into the shader's slots. */
function writeWells(target: THREE.Vector4[], terrain: Terrain) {
  for (let i = 0; i < SLOTS; i++) {
    const w = terrain.wells[i]
    if (w) target[i].set(w.x, w.y, w.depth, w.radius)
    else target[i].set(0, 0, 0, 1)
  }
}

export function DescentBackground(): JSX.Element | null {
  const reducedMotion = useStore(s => s.reducedMotion)
  const tier = useStore(s => s.tier)
  if (HIDDEN || reducedMotion || tier === 'none') return null
  return <Descent />
}

type Viewport = { width: number; height: number }

/**
 * The layer's two objects and the descent's state, outside React: everything here is
 * changed in the frame loop.
 */
class DescentLayer {
  readonly contour: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly position: Float32Array
  private readonly rand: () => number
  private terrain: Terrain | null = null
  private viewport: Viewport | null = null
  private point: Point = { x: 0.5, y: 0.5 }
  /** Crossfade from the old terrain (0) to the current one (1). */
  private mix = 1
  /** Seconds the point has been still, and this descent has run. */
  private still = 0
  private running = 0
  /** The layer's own clock: it stops while the layer is hidden. */
  private now = 0
  private lastSample = -1e6
  /** Next trail slot to write. */
  private next = 0
  frames = 0
  restarts = 0

  constructor(seed: number) {
    this.rand = seededRandom(largeSeed(seed))
    const contour = new THREE.ShaderMaterial({
      vertexShader: CONTOUR_VERTEX,
      fragmentShader: CONTOUR_FRAGMENT,
      uniforms: {
        uOld: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
        uNew: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
        uMix: { value: 1 },
        uFade: { value: 0 },
        uAspect: { value: 1 },
        uDpr: { value: 1 },
        uColor: { value: new THREE.Vector3(...LINE.color) },
        uAlpha: { value: LINE.alpha },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    })
    this.contour = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), contour)

    const count = 2 * (TRAIL_CAPACITY + 1)
    this.position = new Float32Array(count * 3)
    const kind = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      this.position[i * 3 + 2] = -1e6
      const old = i >= TRAIL_CAPACITY + 1
      const head = i % (TRAIL_CAPACITY + 1) === TRAIL_CAPACITY
      kind[i] = (old ? 2 : 0) + (head ? 1 : 0)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aKind', new THREE.BufferAttribute(kind, 1))
    const dots = new THREE.ShaderMaterial({
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      uniforms: {
        uNow: { value: 0 },
        uMix: { value: 1 },
        uFade: { value: 0 },
        uDpr: { value: 1 },
        uColor: { value: new THREE.Vector3(...POINT.color) },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
    })
    this.points = new THREE.Points(geometry, dots)
    for (const [object, order] of [
      [this.contour, -1000],
      [this.points, -999],
    ] as const) {
      object.frustumCulled = false
      object.renderOrder = order
      object.visible = false
    }
  }

  dispose() {
    this.contour.geometry.dispose()
    this.contour.material.dispose()
    this.points.geometry.dispose()
    this.points.material.dispose()
  }

  /**
   * A new terrain for a canvas of this size, crossfaded like any other change (the old
   * one is drawn at the new aspect for those seconds); not for a phone's toolbar coming
   * and going.
   */
  resize(viewport: Viewport) {
    const v = this.viewport
    if (v && v.width === viewport.width && Math.abs(viewport.height - v.height) <= RESIZE_HEIGHT * v.height) return
    this.begin(viewport, v !== null)
    if (v) this.restarts++
  }

  /** Empties one set of trail slots (0: current, 1: old), head included. */
  private clearSet(set: number) {
    const base = set * (TRAIL_CAPACITY + 1)
    for (let i = 0; i <= TRAIL_CAPACITY; i++) this.position[(base + i) * 3 + 2] = -1e6
  }

  /** A new terrain and start. `crossfade` keeps the old terrain and trail to fade out. */
  private begin(viewport: Viewport, crossfade: boolean) {
    const u = this.contour.material.uniforms
    if (crossfade && this.terrain) {
      writeWells(u.uOld.value, this.terrain)
      // the current trail and head become the old set
      const n = (TRAIL_CAPACITY + 1) * 3
      this.position.copyWithin(n, 0, n)
      this.mix = 0
    } else {
      this.clearSet(1)
      this.mix = 1
    }
    this.clearSet(0)
    this.terrain = pickTerrain(this.rand, viewport)
    writeWells(u.uNew.value, this.terrain)
    this.point = pickStart(this.rand, viewport, this.terrain)
    this.still = 0
    this.running = 0
    this.lastSample = -1e6
    this.next = 0
    this.viewport = viewport
  }

  /** One frame: shows or hides the layer, and moves the point while shown. */
  frame(delta: number, dpr: number) {
    const fade = descentFade(explodeShown.value)
    const visible = fade > 0 && this.terrain !== null && this.viewport !== null
    this.contour.visible = this.points.visible = visible
    if (visible) this.advance(Math.min(delta, 0.1), fade, dpr)
    if (import.meta.env.DEV) {
      window.__descent = { opacity: fade, point: [this.point.x, this.point.y], frames: this.frames, restarts: this.restarts }
    }
  }

  private advance(dt: number, fade: number, dpr: number) {
    const terrain = this.terrain!
    const viewport = this.viewport!
    this.now += dt
    this.running += dt
    this.mix = Math.min(1, this.mix + dt / CROSSFADE_SECONDS)
    const aspect = viewport.width / viewport.height
    const step = stepPoint(this.point, terrain, aspect, dt)
    this.point = { x: step.x, y: step.y }
    // a frame with no time in it (two renders in one animation frame) changes nothing
    if (dt > 0) this.still = step.moved / dt < STILL_SPEED ? this.still + dt : 0
    const { x, y } = this.point
    const outside = x < 0 || x > 1 || y < 0 || y > 1
    if (this.still >= SETTLE_SECONDS || this.running >= MAX_DESCENT_SECONDS || outside) {
      this.begin(viewport, true)
      this.restarts++
    }

    // the trail: a sample at most every SAMPLE_SECONDS, and the head where the point is
    const pos = this.position
    if (this.now - this.lastSample >= SAMPLE_SECONDS) {
      const i = this.next * 3
      pos[i] = this.point.x
      pos[i + 1] = this.point.y
      pos[i + 2] = this.now
      this.next = (this.next + 1) % TRAIL_CAPACITY
      this.lastSample = this.now
    }
    const h = TRAIL_CAPACITY * 3
    pos[h] = this.point.x
    pos[h + 1] = this.point.y
    pos[h + 2] = this.now
    this.points.geometry.attributes.position.needsUpdate = true

    const cu = this.contour.material.uniforms
    cu.uMix.value = this.mix
    cu.uFade.value = fade
    cu.uAspect.value = aspect
    cu.uDpr.value = dpr
    const pu = this.points.material.uniforms
    pu.uNow.value = this.now
    pu.uMix.value = this.mix
    pu.uFade.value = fade
    pu.uDpr.value = dpr
    this.frames++
  }
}

const randomSeed = () => FIRST_SEED ?? 1 + Math.floor(Math.random() * 2147483645)

function Descent() {
  const tier = useStore(s => s.tier)
  const { captureHidden } = useGlassMaterials(tier)
  const size = useThree(s => s.size)
  const dpr = useThree(s => s.viewport.dpr)
  const [layer] = useState(() => new DescentLayer(randomSeed()))

  useEffect(
    () => () => {
      layer.dispose()
      if (import.meta.env.DEV) delete window.__descent
    },
    [layer],
  )
  // kept out of the glass's captures of the scene behind it: in the explosion's tail they
  // would draw the full-screen layer twice more a frame, where the frame budget is tightest
  useEffect(() => {
    captureHidden.add(layer.contour)
    captureHidden.add(layer.points)
    return () => {
      captureHidden.delete(layer.contour)
      captureHidden.delete(layer.points)
    }
  }, [captureHidden, layer])
  useEffect(() => layer.resize({ width: size.width, height: size.height }), [layer, size.width, size.height])
  // after the drawn explosion is advanced (-3), before the glass capture renders (-1)
  useFrame((_, delta) => layer.frame(delta, dpr), -2)

  return (
    <>
      <primitive object={layer.contour} />
      <primitive object={layer.points} />
    </>
  )
}
