/** How far, at most, a corner is pulled in, in CSS pixels. The shard's padding exceeds it. */
const MAX_INSET = 9

/**
 * The outline of an engagement's shard, as a CSS polygon: a slightly irregular
 * quadrilateral with one corner knocked off, fixed by the id.
 */
export function shardCut(id: string): string {
  // FNV-1a, then a xorshift step per value drawn
  let h = 0x811c9dc5
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  const next = (lo: number, hi: number) => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    h >>>= 0
    return lo + (h % (hi - lo + 1))
  }
  const inset = () => next(0, MAX_INSET)
  const far = (px: number) => `calc(100% - ${px}px)`
  const chip = next(12, 22)
  const top = inset()
  return `polygon(${inset()}px ${inset()}px, ${far(chip)} ${top}px, 100% ${top + chip}px, ${far(inset())} ${far(inset())}, ${inset()}px ${far(inset())})`
}
