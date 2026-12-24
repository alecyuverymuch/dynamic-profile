import { createContext, useContext } from 'react'
import type * as THREE from 'three'
import type { Tier } from '../state/store'

/** A tile's own logo maps: frost roughness (green channel) and the etched glow. */
export interface TileMaps {
  roughness: THREE.Texture
  glow: THREE.Texture
}

/**
 * One frosted tile's glass, owned by the tile: its own face and edge, so its logo, fade
 * and (later) its edge flash are its own. Made by `makeTileGlass`, disposed by the tile.
 */
export interface TileGlass {
  /** Frosted, with the logo etched in: the slab's front and back (group 0). */
  face: THREE.MeshPhysicalMaterial
  /** Clear broken-edge glass, lit by the hover lamp: the slab's sides and bevel (group 1). */
  edge: THREE.MeshPhysicalMaterial
  /** 1 drawn as it is, 0 gone. */
  setFade: (fade: number) => void
  /**
   * The tile's edge as a share of the canvas's width and of its height: the frost's blur
   * is a share of the tile. Only the high tier blurs.
   */
  setSize: (x: number, y: number) => void
  /**
   * The broken edges' state (see `patchCrack`): `clear` 0 the rest finish, 1 clear glass;
   * `front` the frost returning, in half-widths in from the outline (-1 none yet); `flash`
   * the green flash of fresh fractures.
   */
  setCrack: (clear: number, front: number, flash: number) => void
  dispose: () => void
}

/**
 * Where the tiles are, for the high tier's second capture (the tiles' frost sees the
 * pane's glass through it). Written by GlassTiles each frame, read by the capture owner.
 * UV of the canvas, origin bottom left; `on` false when no tile is drawn.
 */
export interface TileRegion {
  on: boolean
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Writes the region (`null`: no tile drawn). Out here: it is mutated from the frame loop. */
export function setTileRegion(region: TileRegion, box: [number, number, number, number] | null) {
  region.on = box !== null
  if (box) [region.x0, region.y0, region.x1, region.y1] = box
}

export interface GlassMaterials {
  face: THREE.Material | null
  edge: THREE.Material | null
  /** Makes one tile's glass, from the tier's own recipe; null on `none` and until mounted. */
  makeTileGlass: ((maps: TileMaps) => TileGlass) | null
  /**
   * Objects left out of the high tier's capture of the scene behind the glass: anything
   * whose material reads the captured buffer must be in here, or it would see itself.
   * Add on mount, delete on unmount.
   */
  captureHidden: Set<THREE.Object3D>
  tileRegion: TileRegion
}

export const NO_GLASS: GlassMaterials = {
  face: null,
  edge: null,
  makeTileGlass: null,
  captureHidden: new Set(),
  tileRegion: { on: false, x0: 0, y0: 0, x1: 0, y1: 0 },
}

/**
 * The pair built by <GlassCapture>. Kept in a module of its own, away from the material
 * code that gets edited: a hot update of the module that creates a context makes a second
 * context, and readers on the old one would find no provider.
 */
export const GlassContext = createContext<GlassMaterials | null>(null)

/**
 * The shared face and edge materials. Safe to call from any number of components under
 * <GlassCapture>: it reads the shared pair and creates nothing. Both are null until the
 * materials have mounted, and always on the `none` tier, which draws nothing.
 */
export function useGlassMaterials(tier: Tier): GlassMaterials {
  const shared = useContext(GlassContext)
  if (!shared) throw new Error('useGlassMaterials must be called under <GlassCapture>')
  return tier === 'none' ? NO_GLASS : shared
}
