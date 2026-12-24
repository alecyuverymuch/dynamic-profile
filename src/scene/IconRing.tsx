import { useRef, type CSSProperties } from 'react'
import { institutions } from '../content/resume'
import type { Institution } from '../content/types'
import { scrollToSection } from '../scroll/scrollToSection'
import { useIconDock } from '../scroll/useIconDock'
import type { RevealMode } from '../scroll/useScrollTimeline'
import { tileHover, useKeyEndsTouch } from '../ui/tileHover'
import type { HeroPixels } from './layout'

const logoUrl = (logo: string) => `url("${import.meta.env.BASE_URL}${logo.replace(/^\//, '')}")`

/** Only a tile on the ring can be hovered: only the ring's tiles are the scene's glass. */
const onRing = (el: HTMLElement) => (el.dataset.dockState ?? 'ring') === 'ring'

function IconTile({ institution }: { institution: Institution }) {
  const { id, name, logo } = institution
  const hover = tileHover(id, onRing)
  return (
    <button
      type="button"
      className="icon-tile"
      data-icon={id}
      aria-label={`Go to ${name}`}
      onClick={() => {
        hover.onClick()
        scrollToSection(id)
      }}
      {...hover.handlers}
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
  useKeyEndsTouch()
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
