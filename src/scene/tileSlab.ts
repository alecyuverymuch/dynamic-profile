import * as THREE from 'three'
import { institutions } from '../content/resume'
import { SOCIALS } from '../content/socials'
import type { InstitutionId, SocialId } from '../content/types'
import { arcPositions, CAMERA, heroLayout, ringPositions, SOCIAL } from './layout'
import { tileOutline, type V } from './tileFracture'

/**
 * The tiles float this far in front of the pane's origin: further than any part of the
 * pane near the ring comes when it turns as far as it can (a point 25 units from the
 * impact, turned 0.31 rad, plus the shards' own 3 units of relief: 10.7).
 */
export const TILE_DEPTH = 11
/** Scale at which something at TILE_DEPTH covers what it would at z=0. */
export const TILE_SEEN = (CAMERA.z - TILE_DEPTH) / CAMERA.z

/**
 * The slab, in half-widths (the prototype's): `depth` between the two full outlines, and
 * a bevel `bevel` deep and `bevel` in on each face. The front outline lies at z=0, so the
 * slab's widest point covers exactly the tile's box; the rest of it lies behind.
 */
export const SLAB = { depth: 0.16, bevel: 0.012 }

/** The whole tile's outline, counter-clockwise: the rounded square. */
export const TILE_OUTLINE = tileOutline()

/**
 * A slab of glass with `polygon` (tile space, counter-clockwise) as its outline. Groups:
 * 0 the front and back faces, 1 the sides and bevels. The faces' UVs are tile space
 * (-1..1), as the tile's logo maps expect.
 */
export function slabGeometry(polygon: V[]): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(polygon.map(p => new THREE.Vector2(p.x, p.y)))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: SLAB.depth,
    bevelEnabled: true,
    bevelThickness: SLAB.bevel,
    bevelSize: SLAB.bevel,
    bevelOffset: -SLAB.bevel,
    bevelSegments: 1,
    curveSegments: 1,
  })
  geometry.translate(0, 0, -SLAB.depth)
  return geometry
}

export type GlassTileKind = 'institution' | 'social'

export interface GlassTilePlace {
  id: InstitutionId | SocialId
  kind: GlassTileKind
  /** Place in its own list: institution order, or the socials left to right. */
  index: number
  /** In world units at z=0, y up. */
  centre: [number, number]
  /** Half the tile's edge, in world units at z=0. */
  half: number
}

/**
 * Where each of the eight tiles goes for a viewport: the five institutions on the ring,
 * then the three socials on the arc, exactly where `heroPixels` puts their HTML buttons.
 */
export function glassTilePlaces(viewport: { width: number; height: number }): GlassTilePlace[] {
  const layout = heroLayout(viewport)
  const [ix, iy] = layout.impact
  const ring = ringPositions(institutions.length, layout.ringRadius)
  const arc = arcPositions(SOCIAL.count, layout.socialRadius)
  return [
    ...institutions.map(({ id }, index) => ({
      id,
      kind: 'institution' as const,
      index,
      centre: [ix + ring[index][0], iy + ring[index][1]] as [number, number],
      half: layout.tileSize / 2,
    })),
    ...SOCIALS.map(({ id }, index) => ({
      id,
      kind: 'social' as const,
      index,
      centre: [ix + arc[index][0], iy + arc[index][1]] as [number, number],
      half: (layout.tileSize * SOCIAL.tile) / 2,
    })),
  ]
}
