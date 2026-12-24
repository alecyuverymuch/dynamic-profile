import type { CSSProperties } from 'react'
import { SOCIALS } from '../content/socials'
import type { SocialId } from '../content/types'
import { HERO_EXIT } from '../scene/explodeShown'
import type { HeroPixels } from '../scene/layout'
import { useStore } from '../state/store'
import { tileHover, useKeyEndsTouch } from './tileHover'

/** On the arc, a social link is a glass tile: hoverable while the hero is shown. */
function socialHover(id: SocialId) {
  const hover = tileHover(id, () => useStore.getState().explode < HERO_EXIT.stage[1])
  return { ...hover.handlers, onClick: hover.onClick }
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`

/**
 * The three social profiles as glass tiles, the gallery's outer layer: links that open in
 * a new tab, named for a screen reader. They never dock. On the arc they are hovered like
 * the institution tiles (`store.hoveredId`), which cracks their 3D tile.
 *
 * With `at` they lie on the arc under the ring (`heroPixels().socials`), well outside it,
 * in the hero's stage, so they leave with the summary line. Without it they are a row
 * under the summary in the no-canvas strip.
 */
export function SocialLinks({ at }: { at?: HeroPixels }) {
  useKeyEndsTouch()
  return (
    <ul
      className={at ? 'social-links social-links--arc' : 'social-links'}
      aria-label="Profiles"
      style={at && ({ '--social': `${at.socialSize}px` } as CSSProperties)}
    >
      {SOCIALS.map(({ id, name, href, path }, i) => (
        <li
          key={id}
          style={at && { transform: `translate(${px(at.socials[i].x - at.socialSize / 2)}, ${px(at.socials[i].y - at.socialSize / 2)})` }}
        >
          <a
            className="social-link"
            data-social={id}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={name}
            {...(at ? socialHover(id) : null)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d={path} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  )
}
