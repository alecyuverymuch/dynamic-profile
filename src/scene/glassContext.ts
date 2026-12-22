import { createContext, useContext } from 'react'
import type * as THREE from 'three'
import type { Tier } from '../state/store'

export interface GlassMaterials {
  face: THREE.Material | null
  edge: THREE.Material | null
}

export const NO_GLASS: GlassMaterials = { face: null, edge: null }

/**
 * The pair built by <GlassCapture>. Kept in a module of its own, away from the material
 * code that gets edited: a hot update of the module that creates a context makes a second
 * context, and readers on the old one would find no provider.
 */
export const GlassContext = createContext<GlassMaterials | null>(null)

/**
 * The shared face and edge materials. Safe to call from any number of components under
 * <GlassCapture>: it reads the shared pair and creates nothing. Both are null until the
 * materials have mounted, and on tiers other than `high` (only that branch is built so far).
 */
export function useGlassMaterials(tier: Tier): GlassMaterials {
  const shared = useContext(GlassContext)
  if (!shared) throw new Error('useGlassMaterials must be called under <GlassCapture>')
  return tier === 'high' ? shared : NO_GLASS
}
