import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { institutions } from '../content/resume'
import type { InstitutionId } from '../content/types'
import { useStore } from '../state/store'
import { explodeShown, HERO_EXIT } from './explodeShown'
import { useGlassMaterials } from './glassContext'
import { hoverLamp } from './hoverLamp'
import { HOVER, hoverPlacement, type HoverPiece } from './hoverPlacement'
import { CAMERA, heroLayout, ringPositions, worldSize } from './layout'
import { shardsUrl, useShardParts, type ShardPart } from './shardModel'

/** Each institution's place on the ring, looked up every frame without allocating. */
const RING_INDEX = new Map<string, number>(institutions.map((institution, i) => [institution.id, i]))

declare global {
  interface Window {
    /** DEV only: the hover border as last drawn. */
    __hoverBorder?: {
      /** The tile it is around, or was last around. */
      id: InstitutionId | null
      /** Pieces being drawn. */
      visible: number
      /** 0 when gone, 1 when fully formed. */
      formed: number
      /** Its displacement towards the pointer, in world units at z=0 (y up). */
      offset: [number, number]
      /** Nothing about it is changing: fully formed or gone, and the spring at rest. */
      resting: boolean
    }
  }
}

/**
 * The border floats this far in front of the pane's origin: further than any part of
 * the pane near the ring comes when it turns as far as it can (a point 25 units from the
 * impact, turned 0.31 rad, plus the shards' own 3 units of relief: 10.7).
 */
const DEPTH = 11
/** Scale at which something at DEPTH covers what it would at z=0. */
const SEEN = (CAMERA.z - DEPTH) / CAMERA.z

type Fit = {
  parts: ShardPart[]
  /** Turns the piece's long axis onto x. */
  angle: number
  /** Geometry centre, in its own space. */
  centre: [number, number, number]
  length: number
  width: number
  thickness: number
}

/** Long axis, centre and extents of one shard's geometry, from its vertices. */
function measure(parts: ShardPart[]): Fit | null {
  const points: number[] = []
  for (const part of parts) {
    const position = part.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) points.push(position.getX(i), position.getY(i), position.getZ(i))
  }
  const n = points.length / 3
  if (n < 3) return null
  let mx = 0
  let my = 0
  for (let i = 0; i < points.length; i += 3) {
    mx += points[i] / n
    my += points[i + 1] / n
  }
  let xx = 0
  let xy = 0
  let yy = 0
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] - mx
    const y = points[i + 1] - my
    xx += x * x
    xy += x * y
    yy += y * y
  }
  // direction of greatest spread in the pane's plane
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i += 3) {
    const along = points[i] * c + points[i + 1] * s
    const across = -points[i] * s + points[i + 1] * c
    const values = [along, across, points[i + 2]]
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], values[k])
      max[k] = Math.max(max[k], values[k])
    }
  }
  return {
    parts,
    angle,
    // in the turned frame, where the long axis is x
    centre: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    length: max[0] - min[0],
    width: max[1] - min[1],
    thickness: max[2] - min[2],
  }
}

/** Slivers read as a border; squat chips read as gravel, needles as scratches. */
const ASPECT = { min: 2.2, max: 5 }

/** The model's smallest splinters, slender ones first, `count` of them. */
function pickSplinters(all: Map<string, ShardPart[]>, count: number): Fit[] {
  const fits = [...all.values()].map(measure).filter((f): f is Fit => f !== null && f.width > 0 && f.thickness > 0)
  fits.sort((a, b) => a.length - b.length)
  const slender = fits.filter(f => f.length / f.width >= ASPECT.min && f.length / f.width <= ASPECT.max)
  const picked = slender.slice(0, count)
  for (const f of fits) {
    if (picked.length >= count) break
    if (!picked.includes(f)) picked.push(f)
  }
  return picked
}

/** Puts the border exactly where it wants to be, at rest, so a still scene is still. */
function settle(s: { offset: [number, number]; velocity: [number, number] }, wanted: [number, number]) {
  s.offset[0] = wanted[0]
  s.offset[1] = wanted[1]
  s.velocity[0] = s.velocity[1] = 0
}

const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

const pointerWorld = new THREE.Vector2()
/** Where the border wants to be this frame; reused. */
const target2: [number, number] = [0, 0]

/**
 * A border of glass splinters around the hovered or focused icon tile.
 *
 * The pieces are the model's own smallest shards, drawn again with the shared face and
 * edge materials (so on the low tier: the low model's pieces, not transmissive). They
 * form within `HOVER.formMs`, follow the pointer on a spring while it is over the tile,
 * and dissolve within `HOVER.dissolveMs`; under reduced motion they appear, move and go
 * at once.
 *
 * Mount it under <GlassCapture>, *outside* the group that tilts with the pointer: the
 * tiles are fixed on screen, and so is this. It lies in a plane `DEPTH` in front of the
 * pane and is scaled about the camera axis so that it covers exactly what it would at
 * z=0, whatever the pane is doing behind it. Suspends while the model loads.
 */
export function HoverShards() {
  const tier = useStore(s => s.tier)
  const { face, edge } = useGlassMaterials(tier)
  const all = useShardParts(shardsUrl(tier))
  const fits = useMemo(() => pickSplinters(all, HOVER.count), [all])
  const { width, height } = useThree(s => s.size)
  const view = useMemo(() => {
    const layout = heroLayout({ width, height })
    const world = worldSize({ width, height })
    const centres = ringPositions(institutions.length, layout.ringRadius).map(
      ([x, y]): [number, number] => [layout.impact[0] + x, layout.impact[1] + y],
    )
    return { tile: layout.tileSize, centres, half: [world.width / 2, world.height / 2] }
  }, [width, height])

  const pieces = useRef<(THREE.Group | null)[]>([])
  const state = useRef({
    /** The tile the border is around, kept while it dissolves. */
    shown: null as InstitutionId | null,
    formed: 0,
    offset: [0, 0] as [number, number],
    velocity: [0, 0] as [number, number],
    drawn: 0,
  })

  /** The last placement, and what it was worked out for. */
  const cache = useRef({ placed: null as HoverPiece[] | null, index: -1, view: null as unknown, x: 0, y: 0 })

  // the lamp goes out with the border
  useEffect(
    () => () => {
      hoverLamp.reach.value = 0
    },
    [],
  )

  useFrame(({ camera }, delta) => {
    const s = state.current
    const { pointer, reducedMotion, explode } = useStore.getState()
    // the border belongs to the hero at rest: it dissolves the moment the glass starts to
    // lift, and is simply off once the tiles are fading
    const leaving = explode > 0 || explodeShown.value > 0
    // (only institution tiles: kept compiling until Task 4 removes this file)
    const hovered = leaving ? null : useStore.getState().hoveredId
    const hoveredId = hovered !== null && RING_INDEX.has(hovered) ? (hovered as InstitutionId) : null
    if (explodeShown.value >= HERO_EXIT.borderOff) s.formed = 0
    // the spring is stepped over at most this long; the formation runs on the real time
    const dt = Math.min(delta, 0.1)

    // one tile at a time: the border dissolves where it is before forming elsewhere
    if (s.formed === 0 && s.shown !== hoveredId) {
      s.shown = hoveredId
      s.offset[0] = s.offset[1] = 0
      s.velocity[0] = s.velocity[1] = 0
    }
    const target = hoveredId !== null && hoveredId === s.shown ? 1 : 0
    if (reducedMotion) {
      s.shown = hoveredId
      s.formed = hoveredId === null ? 0 : 1
    } else if (target > s.formed) s.formed = Math.min(1, s.formed + (delta * 1000) / HOVER.formMs)
    else if (target < s.formed) s.formed = Math.max(0, s.formed - (delta * 1000) / HOVER.dissolveMs)

    const index = s.shown === null ? -1 : (RING_INDEX.get(s.shown) ?? -1)
    if (s.formed === 0 || index < 0 || fits.length === 0) {
      if (s.drawn > 0) for (const piece of pieces.current) if (piece) piece.visible = false
      s.drawn = 0
      hoverLamp.reach.value = 0
      if (import.meta.env.DEV) {
        window.__hoverBorder = { id: s.shown, visible: 0, formed: 0, offset: [0, 0], resting: target === 0 }
      }
      return
    }

    // where the border wants to be: towards the pointer, while the pointer is on the tile
    const centre = view.centres[index]
    const { tile } = view
    pointerWorld.set(pointer.x * view.half[0] - centre[0], -pointer.y * view.half[1] - centre[1])
    const wanted = target2
    wanted[0] = 0
    wanted[1] = 0
    if (Math.max(Math.abs(pointerWorld.x), Math.abs(pointerWorld.y)) <= tile / 2) {
      pointerWorld.clampLength(0, tile * HOVER.maxDisplacement)
      wanted[0] = pointerWorld.x * HOVER.follow
      wanted[1] = pointerWorld.y * HOVER.follow
    }
    if (reducedMotion) settle(s, wanted)
    else if (s.offset[0] !== wanted[0] || s.offset[1] !== wanted[1] || s.velocity[0] !== 0 || s.velocity[1] !== 0) {
      const { stiffness, damping } = HOVER.spring
      const steps = Math.max(1, Math.ceil(dt * 120))
      const h = dt / steps
      for (let step = 0; step < steps; step++) {
        for (let k = 0; k < 2; k++) {
          s.velocity[k] += ((wanted[k] - s.offset[k]) * stiffness - s.velocity[k] * damping) * h
          s.offset[k] += s.velocity[k] * h
        }
      }
      if (Math.hypot(wanted[0] - s.offset[0], wanted[1] - s.offset[1]) < 1e-3 && Math.hypot(s.velocity[0], s.velocity[1]) < 1e-2) settle(s, wanted)
    }

    // the same border while it stands still: worked out again only when it moves
    const c = cache.current
    if (!c.placed || c.index !== index || c.view !== view || c.x !== s.offset[0] || c.y !== s.offset[1]) {
      c.placed = hoverPlacement(HOVER.count, centre, tile * HOVER.radius, s.offset, index + 1)
      c.index = index
      c.view = view
      c.x = s.offset[0]
      c.y = s.offset[1]
    }
    const placed = c.placed
    let drawn = 0
    for (let i = 0; i < placed.length; i++) {
      const piece = pieces.current[i]
      if (!piece) continue
      // pieces start one after another round the border; each takes the rest of the time
      const e = easeOut((s.formed - (i / placed.length) * HOVER.stagger) / (1 - HOVER.stagger))
      piece.visible = e > 0.001
      if (!piece.visible) continue
      drawn++
      const { position, rotation, scale } = placed[i]
      const outX = position[0] - centre[0] - s.offset[0]
      const outY = position[1] - centre[1] - s.offset[1]
      const away = ((1 - e) * tile * HOVER.flyIn) / (Math.hypot(outX, outY) || 1)
      piece.position.set(position[0] + outX * away, position[1] + outY * away, position[2])
      piece.rotation.set(rotation[0] + (1 - e) * 0.9, rotation[1] - (1 - e) * 0.6, rotation[2] + (1 - e) * 1.1)
      piece.scale.setScalar(scale * e)
    }
    s.drawn = drawn
    // the lamp hangs over the border's centre, in the border's own (scaled) plane
    const { light } = HOVER
    hoverLamp.position.value
      .set((centre[0] + s.offset[0] * light.travel) * SEEN, (centre[1] + s.offset[1] * light.travel) * SEEN, DEPTH + tile * light.height * SEEN)
      .applyMatrix4(camera.matrixWorldInverse)
    hoverLamp.color.value.set(light.color).multiplyScalar(light.intensity * (tier === 'low' ? light.low : 1) * easeOut(s.formed))
    hoverLamp.reach.value = tile * light.reach * SEEN
    if (import.meta.env.DEV) {
      window.__hoverBorder = {
        id: s.shown,
        visible: drawn,
        formed: s.formed,
        offset: [s.offset[0], s.offset[1]],
        resting: s.formed === target && s.velocity[0] === 0 && s.velocity[1] === 0 && s.offset[0] === wanted[0] && s.offset[1] === wanted[1],
      }
    }
  }, -2)

  if (!face || !edge) return null
  const length = view.tile * HOVER.length
  const thickness = view.tile * HOVER.thickness
  return (
    <group name="hover-shards" position={[0, 0, DEPTH]} scale={SEEN}>
      {Array.from({ length: HOVER.count }, (_, i) => {
        const fit = fits[i % Math.max(1, fits.length)]
        if (!fit) return null
        const k = length / fit.length
        const kz = thickness / fit.thickness
        return (
          <group
            key={i}
            ref={group => {
              pieces.current[i] = group
            }}
            visible={false}
          >
            {/* the splinter, centred, its long axis on x, at unit relative scale */}
            <group scale={[k, k, kz]}>
              <group position={[-fit.centre[0], -fit.centre[1], -fit.centre[2]]} rotation={[0, 0, -fit.angle]}>
                {fit.parts.map((part, j) => (
                  <mesh key={j} geometry={part.geometry} material={part.kind === 'edge' ? edge : face} />
                ))}
              </group>
            </group>
          </group>
        )
      })}
    </group>
  )
}
