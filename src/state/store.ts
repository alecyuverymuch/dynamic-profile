import { create } from 'zustand'
import type { TileId } from '../content/types'

export type Tier = 'high' | 'low' | 'none'

interface State {
  explode: number
  /** The tile under the pointer or keyboard focus: an institution on the ring, or a social link. */
  hoveredId: TileId | null
  /** How it came to be hovered: `key` is keyboard focus without a pointer (cracks from the top edge). */
  hoverVia: 'pointer' | 'key'
  /** x right-positive, y down-positive, both -1..1 */
  pointer: { x: number; y: number }
  tier: Tier
  reducedMotion: boolean
  /** The 3D glass tiles have drawn: the HTML tiles on the ring and the arc hide their own glass. */
  glassTiles: boolean
  setExplode: (n: number) => void
  setHovered: (id: TileId | null, via?: 'pointer' | 'key') => void
  setPointer: (x: number, y: number) => void
  setTier: (t: Tier) => void
  setReducedMotion: (b: boolean) => void
  setGlassTiles: (b: boolean) => void
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export const useStore = create<State>(set => ({
  explode: 0,
  hoveredId: null,
  hoverVia: 'pointer',
  pointer: { x: 0, y: 0 },
  tier: 'high',
  reducedMotion: false,
  glassTiles: false,
  setExplode: n => set({ explode: clamp(n, 0, 1) }),
  setHovered: (id, via = 'pointer') => set({ hoveredId: id, hoverVia: via }),
  setPointer: (x, y) => set({ pointer: { x: clamp(x, -1, 1), y: clamp(y, -1, 1) } }),
  setTier: tier => set({ tier }),
  setReducedMotion: reducedMotion => set({ reducedMotion }),
  setGlassTiles: glassTiles => set({ glassTiles }),
}))
