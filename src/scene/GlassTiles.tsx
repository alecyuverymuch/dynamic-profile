import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import type { TileId } from '../content/types'
import { HERO_EXIT } from './explodeShown'
import { setTileRegion, useGlassMaterials, type TileGlass, type TileMaps } from './glassContext'
import { hoverLamp } from './hoverLamp'
import { pixelsPerUnit, worldSize } from './layout'
import { seededRandom } from './random'
import { crackPieces, CRACK_MOTION, mend, newClock, piecePose, settled, step, strike, type CrackClock, type CrackPiece } from './tileCrack'
import { entryAlong, topEntry, type V } from './tileFracture'
import { logoMask, tileLogoSources, tileMaps } from './tileLogos'
import { glassTilePlaces, slabGeometry, TILE_DEPTH, TILE_OUTLINE, TILE_SEEN, type GlassTileKind, type GlassTilePlace } from './tileSlab'

type CrackState = 'whole' | 'cracking' | 'held' | 'mending'

declare global {
  interface Window {
    /** DEV only: the crack of the tile hovered last. */
    __tileCrack?: {
      id: TileId | null
      state: CrackState
      /** Pieces drawn. */
      pieces: number
      /** Nothing about it is changing: whole, or fully cracked with the pointer still. */
      resting: boolean
      /** Seconds since the strike, or since the leave while mending: for screenshots. */
      clock: number
      /** The returning frost, half-widths in from the outline (-1 before it starts). */
      front: number
    }
    /** DEV only: the glass tiles as last drawn. */
    __glassTiles?: {
      /** Every tile has drawn: the HTML tiles have hidden their own glass. */
      ready: boolean
      tiles: {
        id: string
        kind: GlassTileKind
        visible: boolean
        /** 1 drawn as it is, 0 gone. */
        fade: number
        /** The front outline projected, in CSS pixels from the canvas's top left. */
        box: { left: number; top: number; right: number; bottom: number }
      }[]
    }
  }
}

/** At most this many tiles hold pieces (one cracking, one mending). */
const MAX_CRACKED = 2
/** The pointer further than this (half-widths) from a tile it hovers is stale (a tap): strike from the top. */
const ENTRY_REACH = 2
/**
 * The lamp over a cracked tile (see hoverLamp.ts): without a light of their own, clear
 * broken edges over a dark pane are all but invisible. Candela at `height` tile edges over
 * the pointer's place on the tile (`travel` of the way from the centre), lighting nothing
 * beyond `reach` edges; `low` times as bright on the low tier, for the same reading.
 */
const CRACK_LAMP = { light: { color: '#dff3ee', intensity: 90000, low: 10, height: 1.0, travel: 1, reach: 2.0 } }

/** A tile's crack and tilt. */
type Crack = {
  clock: CrackClock
  pieces: CrackPiece[]
  reach: number
  meshes: THREE.Mesh[]
  /** The pointer's pull on the tile, in half-widths; it turns CRACK_MOTION.tilt per unit. */
  tilt: { x: number; y: number }
  tiltAtRest: boolean
}
const newCrack = (): Crack => ({ clock: newClock(), pieces: [], reach: 0, meshes: [], tilt: { x: 0, y: 0 }, tiltAtRest: true })

/** Each tile's fade this frame; reused. */
const fades: number[] = []
/** The pointer in a tile's space; reused. */
const pointerTile = { x: 0, y: 0 }
const previousTile = { x: 0, y: 0 }

/** The store's pointer (-1..1 over the viewport, y down) in `place`'s tile space. */
function toTile(pointer: { x: number; y: number }, place: GlassTilePlace, world: { width: number; height: number }, out: V) {
  out.x = ((pointer.x * world.width) / 2 - place.centre[0]) / place.half
  out.y = ((-pointer.y * world.height) / 2 - place.centre[1]) / place.half
  return out
}

/** The tiles' capture covers each drawn tile out to this many half-widths from its centre. */
const REGION_MARGIN = 1.6

/** Frames drawn with every tile in place before the HTML tiles hide their own glass. */
const READY_FRAMES = 2

/** The social links' layer fades linearly over `HERO_EXIT.stage` (index.css `.hero-stage`). */
function stageOpacity(explode: number): number {
  const [from, to] = HERO_EXIT.stage
  return Math.min(1, Math.max(0, 1 - (explode - from) / (to - from)))
}

/** The HTML button for an institution tile, found again if it was remounted. */
function findButton(cache: (HTMLElement | null)[], index: number, id: string): HTMLElement | null {
  const known = cache[index]
  if (known?.isConnected) return known
  return (cache[index] = document.querySelector<HTMLElement>(`button.icon-tile[data-icon="${id}"]`))
}

const corner = new THREE.Vector3()

/** The tile's front outline (local z = 0) as a box on screen. */
function projectedBox(mesh: THREE.Mesh, camera: THREE.Camera, size: { width: number; height: number }) {
  mesh.updateWorldMatrix(true, false)
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    corner.set(x, y, 0)
    mesh.localToWorld(corner).project(camera)
    const px = ((corner.x + 1) / 2) * size.width
    const py = ((1 - corner.y) / 2) * size.height
    box.left = Math.min(box.left, px)
    box.right = Math.max(box.right, px)
    box.top = Math.min(box.top, py)
    box.bottom = Math.max(box.bottom, py)
  }
  return box
}

/**
 * The eight icon tiles as slabs of frosted glass: the five institutions on the ring and
 * the three socials on the arc, each over its HTML button, which stays the click, focus
 * and screen-reader target. Each tile has its own glass (`makeTileGlass`): the face
 * frosted from the shared capture, with its logo etched in, and clear edges.
 *
 * Mount it under <GlassCapture>, outside the group that tilts with the pointer: like the
 * HTML tiles, these are fixed on screen. They lie in a plane TILE_DEPTH in front of the
 * pane, scaled about the camera axis so that each front outline covers exactly what it
 * would at z=0. The group is kept out of the high tier's capture (`captureHidden`).
 *
 * Hand-off: an institution tile is drawn only while its button is on the ring
 * (`data-dock-state`), so the HTML tile makes the flight; the socials fade with the
 * summary line. Once every tile has drawn, `store.glassTiles` lets the HTML tiles hide
 * their own glass (index.css); until then, or if the logos fail, they show as before.
 */
export function GlassTiles() {
  const tier = useStore(s => s.tier)
  const { makeTileGlass, captureHidden, tileRegion } = useGlassMaterials(tier)
  const { width, height } = useThree(s => s.size)
  const places = useMemo(() => glassTilePlaces({ width, height }), [width, height])
  const geometry = useMemo(() => slabGeometry(TILE_OUTLINE), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  // each tile's logo maps, drawn once
  const [maps, setMaps] = useState<TileMaps[] | null>(null)
  useEffect(() => {
    let live = true
    let made: TileMaps[] = []
    Promise.all(tileLogoSources().map(source => source.then(logoMask)))
      .then(masks => {
        made = masks.map(tileMaps)
        if (live) setMaps(made)
        else made.forEach(m => (m.roughness.dispose(), m.glow.dispose()))
      })
      .catch(error => console.error('GlassTiles: could not draw the logos', error))
    return () => {
      live = false
      made.forEach(m => (m.roughness.dispose(), m.glow.dispose()))
    }
  }, [])

  // each tile's glass, for this tier's recipe
  const [glass, setGlass] = useState<TileGlass[] | null>(null)
  useEffect(() => {
    if (!maps || !makeTileGlass) return
    const made = maps.map(m => makeTileGlass(m))
    // GPU resources made and disposed with the effect, not during render (StrictMode
    // renders twice and would leak one set)
    // eslint-disable-next-line react/set-state-in-effect
    setGlass(made)
    return () => {
      setGlass(null)
      useStore.getState().setGlassTiles(false)
      made.forEach(g => g.dispose())
    }
  }, [maps, makeTileGlass])

  const group = useRef<THREE.Group>(null)
  useEffect(() => {
    const object = group.current
    if (!object) return
    captureHidden.add(object)
    return () => void captureHidden.delete(object)
  }, [captureHidden])

  const tileGroups = useRef<(THREE.Group | null)[]>([])
  const slabs = useRef<(THREE.Mesh | null)[]>([])
  const buttons = useRef<(HTMLElement | null)[]>([])
  const drawn = useRef(0)
  useEffect(() => {
    drawn.current = 0
  }, [glass])

  /** Per tile: its crack, if it holds pieces, and its tilt. */
  const cracks = useRef<Crack[]>(Array.from({ length: places.length }, newCrack))
  /** Tiles holding pieces, oldest first. */
  const order = useRef<number[]>([])
  /** The tile hovered as of the last frame, the one hovered last of all, and where the lamp is (tile space). */
  const hover = useRef({ tile: -1, last: -1, lamp: { x: 0, y: 0 }, previous: { x: 0, y: 0 } })

  /** Takes a tile's pieces away: the slab is whole again. */
  const clearPieces = (i: number) => {
    const crack = cracks.current[i]
    const group = tileGroups.current[i]
    for (const mesh of crack.meshes) {
      group?.remove(mesh)
      mesh.geometry.dispose()
    }
    crack.meshes.length = 0
    crack.pieces = []
    crack.clock.phase = 'done'
    glass?.[i]?.setCrack(0, -1, 0)
    const at = order.current.indexOf(i)
    if (at >= 0) order.current.splice(at, 1)
  }

  /** Cuts tile `i` from a strike at `entry`, heading `dir`: a new crack every time. */
  const crackTile = (i: number, entry: V, dir: V, reduced: boolean) => {
    const group = tileGroups.current[i]
    if (!glass || !group) return
    clearPieces(i)
    // at most two tiles hold pieces: the oldest mend finishes at once
    while (order.current.length >= MAX_CRACKED) clearPieces(order.current[0])
    const crack = cracks.current[i]
    const { pieces, reach } = crackPieces(entry, dir, seededRandom(1e8 + Math.floor(Math.random() * 2e9)))
    crack.pieces = pieces
    crack.reach = reach
    for (const piece of pieces) {
      const mesh = new THREE.Mesh(slabGeometry(piece.polygon), [glass[i].face, glass[i].edge])
      mesh.matrixAutoUpdate = false
      mesh.name = `glass-tile-piece-${places[i].id}`
      group.add(mesh)
      crack.meshes.push(mesh)
    }
    strike(crack.clock, reduced)
    order.current.push(i)
  }

  // pieces go with the glass they are made of, and with the component
  useEffect(
    () => () => {
      for (let i = 0; i < cracks.current.length; i++) clearPieces(i)
      hoverLamp.reach.value = 0
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clearPieces reads the glass of this render
    [glass],
  )

  // before the capture (-1), so it sees which tiles are hidden
  useFrame(({ camera }, delta) => {
    if (!glass) return setTileRegion(tileRegion, null)
    const { explode, reducedMotion: reduced, hoveredId, hoverVia, pointer } = useStore.getState()
    const dt = Math.min(delta, 0.1)
    const socials = reduced ? 1 : stageOpacity(explode)
    const unit = pixelsPerUnit({ width, height })
    const report: NonNullable<Window['__glassTiles']>['tiles'] | null = import.meta.env.DEV ? [] : null
    const world = worldSize({ width, height })
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let i = 0; i < places.length; i++) {
      const place = places[i]
      let fade = 1
      if (place.kind === 'institution') {
        // a tile leaving the ring is the HTML tile's from its first step
        const state = findButton(buttons.current, i, place.id)?.dataset.dockState ?? 'ring'
        if (state !== 'ring') fade = 0
      } else fade = socials
      fades[i] = fade
    }

    // the hovered tile cracks, the one left mends. A tile cracks for as long as it is
    // shown, scrolled or not; one that has gone (flying to its panel, or faded with the
    // hero) loses its pieces at once, with nothing left to see mend.
    let target = -1
    if (hoveredId !== null)
      for (let i = 0; i < places.length; i++) if (places[i].id === hoveredId && fades[i] > 0) target = i
    for (let k = order.current.length - 1; k >= 0; k--) if (fades[order.current[k]] === 0) clearPieces(order.current[k])
    const h = hover.current
    if (target !== h.tile) {
      if (h.tile >= 0) {
        mend(cracks.current[h.tile].clock, reduced)
        if (cracks.current[h.tile].clock.phase === 'done') clearPieces(h.tile)
      }
      if (target >= 0) {
        toTile(pointer, places[target], world, pointerTile)
        const far = Math.max(Math.abs(pointerTile.x), Math.abs(pointerTile.y)) > ENTRY_REACH
        // where last frame's step crossed the edge, not the edge nearest where the pointer is now
        toTile(h.previous, places[target], world, previousTile)
        const { entry, dir } = hoverVia === 'key' || far ? topEntry() : entryAlong(previousTile, pointerTile)
        crackTile(target, entry, dir, reduced)
        h.last = target
      }
      h.tile = target
    }

    let lampTile = -1
    let lampLevel = 0
    for (let i = 0; i < places.length; i++) {
      const place = places[i]
      const group = tileGroups.current[i]
      const slab = slabs.current[i]
      if (!group || !slab) continue
      const fade = fades[i]
      group.visible = fade > 0
      glass[i].setFade(fade)
      if (group.visible) {
        // the region the tiles' capture covers: every drawn tile, with room for the blur
        const reach = place.half * REGION_MARGIN
        x0 = Math.min(x0, place.centre[0] - reach)
        x1 = Math.max(x1, place.centre[0] + reach)
        y0 = Math.min(y0, place.centre[1] - reach)
        y1 = Math.max(y1, place.centre[1] + reach)
      }
      const edge = 2 * place.half * unit
      glass[i].setSize(edge / width, edge / height)

      const crack = cracks.current[i]
      if (crack.meshes.length && fade === 0) clearPieces(i)
      if (!reduced) step(crack.clock, dt)
      if (crack.meshes.length && crack.clock.phase === 'done') clearPieces(i)
      const cracked = crack.meshes.length > 0
      // the pointer's place on the tile, while it is the hovered one
      let onTile = false
      if (i === h.tile && hoverVia === 'pointer') {
        toTile(pointer, place, world, pointerTile)
        onTile = Math.max(Math.abs(pointerTile.x), Math.abs(pointerTile.y)) <= 1
      }
      // tilt towards the pointer, frame-rate independent; snap when there
      const tx = onTile && cracked && !reduced ? pointerTile.x : 0
      const ty = onTile && cracked && !reduced ? pointerTile.y : 0
      const k = reduced ? 1 : 1 - Math.pow(1 - CRACK_MOTION.tiltLerp, dt * 60)
      const tilt = crack.tilt
      tilt.x += (tx - tilt.x) * k
      tilt.y += (ty - tilt.y) * k
      crack.tiltAtRest = Math.abs(tx - tilt.x) < 1e-4 && Math.abs(ty - tilt.y) < 1e-4
      if (crack.tiltAtRest) {
        tilt.x = tx
        tilt.y = ty
      }
      group.rotation.set(-tilt.y * CRACK_MOTION.tilt, tilt.x * CRACK_MOTION.tilt, 0)

      slab.visible = !cracked
      if (cracked) {
        const pressAt = onTile && !reduced ? pointerTile : null
        for (let j = 0; j < crack.meshes.length; j++) {
          const mesh = crack.meshes[j]
          piecePose(crack.pieces[j], crack.clock, crack.reach, pressAt, mesh.matrix)
          mesh.matrixWorldNeedsUpdate = true
        }
        glass[i].setCrack(1, crack.clock.front, crack.clock.flash)
        // the lamp: over the hovered tile, else the latest one still mending, dimming as it settles
        if (i === h.tile) {
          lampTile = i
          lampLevel = 1
          if (onTile) {
            h.lamp.x = pointerTile.x
            h.lamp.y = pointerTile.y
          }
        } else if (lampTile !== h.tile || lampTile < 0) {
          lampTile = i
          lampLevel = crack.clock.open
        }
      }
      report?.push({ id: place.id, kind: place.kind, visible: group.visible, fade, box: projectedBox(slab, camera, { width, height }) })
    }

    if (lampTile >= 0 && lampLevel > 0) {
      const place = places[lampTile]
      const tile = 2 * place.half
      const { light } = CRACK_LAMP
      hoverLamp.position.value
        .set(
          (place.centre[0] + h.lamp.x * place.half * light.travel) * TILE_SEEN,
          (place.centre[1] + h.lamp.y * place.half * light.travel) * TILE_SEEN,
          TILE_DEPTH + tile * light.height * TILE_SEEN,
        )
        .applyMatrix4(camera.matrixWorldInverse)
      hoverLamp.color.value.set(light.color).multiplyScalar(light.intensity * (tier === 'low' ? light.low : 1) * lampLevel)
      hoverLamp.reach.value = tile * light.reach * TILE_SEEN
    } else hoverLamp.reach.value = 0

    setTileRegion(
      tileRegion,
      x1 > x0 ? [0.5 + x0 / world.width, 0.5 + y0 / world.height, 0.5 + x1 / world.width, 0.5 + y1 / world.height] : null,
    )
    if (drawn.current <= READY_FRAMES && ++drawn.current === READY_FRAMES) useStore.getState().setGlassTiles(true)
    if (report) {
      window.__glassTiles = { ready: drawn.current >= READY_FRAMES, tiles: report }
      const last = h.last >= 0 ? cracks.current[h.last] : null
      const state: CrackState = !last || last.meshes.length === 0 ? 'whole' : last.clock.phase === 'mending' ? 'mending' : last.clock.phase === 'cracking' ? 'cracking' : 'held'
      window.__tileCrack = {
        id: h.last >= 0 ? places[h.last].id : null,
        state,
        pieces: last?.meshes.length ?? 0,
        resting: state === 'whole' || (state === 'held' && settled(last!.clock) && last!.tiltAtRest),
        clock: last?.clock.clock ?? 0,
        front: last?.clock.front ?? -1,
      }
    }
    h.previous.x = pointer.x
    h.previous.y = pointer.y
  }, -2)

  return (
    <group ref={group} name="glass-tiles" position={[0, 0, TILE_DEPTH]} scale={TILE_SEEN}>
      {glass &&
        places.map((place, i) => (
          <group
            key={place.id}
            ref={g => {
              tileGroups.current[i] = g
            }}
            position={[place.centre[0], place.centre[1], 0]}
            scale={place.half}
          >
            <mesh
              ref={mesh => {
                slabs.current[i] = mesh
              }}
              name={`glass-tile-${place.id}`}
              geometry={geometry}
              material={[glass[i].face, glass[i].edge]}
            />
          </group>
        ))}
    </group>
  )
}
