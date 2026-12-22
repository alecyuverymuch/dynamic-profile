import { useEffect, type CSSProperties } from 'react'
import { institutions } from '../content/resume'
import type { Institution } from '../content/types'
import { scrollToSection } from '../scroll/scrollToSection'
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

function IconTile({ institution, style }: { institution: Institution; style?: CSSProperties }) {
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
      style={style}
      onClick={() => {
        touching = false
        scrollToSection(id)
      }}
      onPointerEnter={e => {
        touching = e.pointerType === 'touch'
        setHovered(id)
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
      onFocus={() => {
        if (!touching) setHovered(id)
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
 * With `at` (from `heroPixels`), they sit on the ring around the impact point: absolutely
 * positioned inside the nearest positioned ancestor, which must cover the same box as the
 * canvas. They do not follow the pane's pointer tilt: the pane turns about the impact
 * point, so the ring's centre never moves on screen. Without `at` they are a plain row.
 *
 * Each button carries `data-icon="<id>"`; Task 9 docks these same elements.
 */
export function IconRing({ at }: { at?: HeroPixels }) {
  useEffect(() => {
    const keyed = () => {
      touching = false
    }
    window.addEventListener('keydown', keyed, true)
    return () => window.removeEventListener('keydown', keyed, true)
  }, [])
  return (
    <nav
      className={at ? 'icon-ring' : 'icon-ring icon-ring--row'}
      aria-label="Resume sections"
      style={at && ({ '--tile': `${at.tileSize}px` } as CSSProperties)}
    >
      {institutions.map((institution, i) => (
        <IconTile
          key={institution.id}
          institution={institution}
          style={at && { left: at.tiles[i].x, top: at.tiles[i].y }}
        />
      ))}
    </nav>
  )
}
