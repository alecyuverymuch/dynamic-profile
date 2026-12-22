import { useEffect, useRef, type CSSProperties, type SyntheticEvent } from 'react'
import { institutions } from '../content/resume'
import type { Institution } from '../content/types'
import { scrollToSection } from '../scroll/scrollToSection'
import { useIconDock } from '../scroll/useIconDock'
import type { RevealMode } from '../scroll/useScrollTimeline'
import { useStore } from '../state/store'
import type { HeroPixels } from './layout'

/**
 * A touch has no hover. When a finger lands on a tile the border may flash, but nothing
 * stays hovered once it lifts: the tap also focuses the button, and that focus must not
 * count as a hover the way keyboard focus does. True from the moment a finger lands
 * until the tap's click (its last event), a cancel, or the next mouse or key input.
 */
let touching = false

const logoUrl = (logo: string) => `url("${import.meta.env.BASE_URL}${logo.replace(/^\//, '')}")`

/** Only a tile on the ring can be hovered: the hover border is drawn around ring slots. */
const onRing = (e: SyntheticEvent<HTMLElement>) => (e.currentTarget.dataset.dockState ?? 'ring') === 'ring'

function IconTile({ institution }: { institution: Institution }) {
  const { id, name, logo } = institution
  const setHovered = useStore(s => s.setHovered)
  const leave = () => {
    // only clear a hover that is still this tile's
    if (useStore.getState().hoveredId === id) setHovered(null)
  }
  return (
    <button
      type="button"
      className="icon-tile"
      data-icon={id}
      aria-label={`Go to ${name}`}
      onClick={() => {
        touching = false
        scrollToSection(id)
      }}
      onPointerEnter={e => {
        touching = e.pointerType === 'touch'
        if (onRing(e)) setHovered(id)
      }}
      onPointerDown={e => {
        touching = e.pointerType === 'touch'
      }}
      onPointerUp={e => {
        if (e.pointerType === 'touch') leave()
      }}
      onPointerCancel={() => {
        touching = false
        leave()
      }}
      onPointerLeave={leave}
      onFocus={e => {
        if (!touching && onRing(e)) setHovered(id)
      }}
      onBlur={leave}
    >
      <span className="icon-tile__logo" style={{ maskImage: logoUrl(logo), WebkitMaskImage: logoUrl(logo) }} />
    </button>
  )
}

/**
 * The five institution tiles: real buttons, one per institution in resume order.
 *
 * With `at` (from `heroPixels`), they sit on the ring around the impact point, in
 * viewport pixels (fixed), or, under reduced motion, in the hero's first screen. The
 * `nav` is then a zero-height layer that must sit at the hero's top left, which is the
 * page's. They do not follow the pane's pointer tilt: the pane turns about the impact
 * point, so the ring's centre never moves on screen. Without `at` they are a plain row,
 * each in a slot that keeps its place in the row while the tile is away.
 *
 * Each button carries `data-icon="<id>"`. `useIconDock` moves these same elements into
 * the section panels' dock boxes as the page scrolls (`data-dock-state`).
 */
export function IconRing({ at, mode }: { at?: HeroPixels; mode: RevealMode }) {
  const navRef = useRef<HTMLElement>(null)
  useIconDock(navRef, at, mode)
  useEffect(() => {
    const keyed = () => {
      touching = false
    }
    window.addEventListener('keydown', keyed, true)
    return () => window.removeEventListener('keydown', keyed, true)
  }, [])
  return (
    <nav
      ref={navRef}
      className={[at ? 'icon-ring' : 'icon-ring icon-ring--row', mode !== 'scroll' && 'icon-ring--snap'].filter(Boolean).join(' ')}
      aria-label="Resume sections"
      style={at && ({ '--tile': `${at.tileSize}px` } as CSSProperties)}
    >
      {institutions.map(institution => (
        <span key={institution.id} className="icon-slot">
          <IconTile institution={institution} />
        </span>
      ))}
    </nav>
  )
}
