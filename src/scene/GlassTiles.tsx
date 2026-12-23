import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { HERO_EXIT } from './explodeShown'
import { useGlassMaterials, type TileGlass, type TileMaps } from './glassContext'
import { pixelsPerUnit } from './layout'
import { logoMask, tileLogoSources, tileMaps } from './tileLogos'
import { glassTilePlaces, slabGeometry, TILE_DEPTH, TILE_OUTLINE, TILE_SEEN, type GlassTileKind } from './tileSlab'

declare global {
  interface Window {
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
  const { makeTileGlass, captureHidden } = useGlassMaterials(tier)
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

  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const buttons = useRef<(HTMLElement | null)[]>([])
  const drawn = useRef(0)
  useEffect(() => {
    drawn.current = 0
  }, [glass])

  // before the capture (-1), so it sees which tiles are hidden
  useFrame(({ camera }) => {
    if (!glass) return
    const { explode, reducedMotion } = useStore.getState()
    const socials = reducedMotion ? 1 : stageOpacity(explode)
    const unit = pixelsPerUnit({ width, height })
    const report: NonNullable<Window['__glassTiles']>['tiles'] | null = import.meta.env.DEV ? [] : null
    for (let i = 0; i < places.length; i++) {
      const mesh = meshes.current[i]
      const place = places[i]
      if (!mesh) continue
      let fade = 1
      if (place.kind === 'institution') {
        // a tile leaving the ring is the HTML tile's from its first step
        const state = findButton(buttons.current, i, place.id)?.dataset.dockState ?? 'ring'
        if (state !== 'ring') fade = 0
      } else fade = socials
      mesh.visible = fade > 0
      glass[i].setFade(fade)
      const edge = 2 * place.half * unit
      glass[i].setSize(edge / width, edge / height)
      report?.push({ id: place.id, kind: place.kind, visible: mesh.visible, fade, box: projectedBox(mesh, camera, { width, height }) })
    }
    if (drawn.current <= READY_FRAMES && ++drawn.current === READY_FRAMES) useStore.getState().setGlassTiles(true)
    if (report) window.__glassTiles = { ready: drawn.current >= READY_FRAMES, tiles: report }
  }, -2)

  return (
    <group ref={group} name="glass-tiles" position={[0, 0, TILE_DEPTH]} scale={TILE_SEEN}>
      {glass &&
        places.map((place, i) => (
          <mesh
            key={place.id}
            ref={mesh => {
              meshes.current[i] = mesh
            }}
            name={`glass-tile-${place.id}`}
            geometry={geometry}
            material={[glass[i].face, glass[i].edge]}
            position={[place.centre[0], place.centre[1], 0]}
            scale={place.half}
          />
        ))}
    </group>
  )
}
