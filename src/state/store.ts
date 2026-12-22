import { create } from 'zustand'
import type { InstitutionId } from '../content/types'

export type Tier = 'high' | 'low' | 'none'

interface State {
  explode: number
  hoveredId: InstitutionId | null
  /** x right-positive, y down-positive, both -1..1 */
  pointer: { x: number; y: number }
  tier: Tier
  reducedMotion: boolean
  setExplode: (n: number) => void
  setHovered: (id: InstitutionId | null) => void
  setPointer: (x: number, y: number) => void
  setTier: (t: Tier) => void
  setReducedMotion: (b: boolean) => void
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export const useStore = create<State>(set => ({
  explode: 0,
  hoveredId: null,
  pointer: { x: 0, y: 0 },
  tier: 'high',
  reducedMotion: false,
  setExplode: n => set({ explode: clamp(n, 0, 1) }),
  setHovered: id => set({ hoveredId: id }),
  setPointer: (x, y) => set({ pointer: { x: clamp(x, -1, 1), y: clamp(y, -1, 1) } }),
  setTier: tier => set({ tier }),
  setReducedMotion: reducedMotion => set({ reducedMotion }),
}))
