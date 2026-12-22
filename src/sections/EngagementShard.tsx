import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Engagement } from '../content/types'
import { shardCut } from './shardCut'

/**
 * One engagement: a button shaped like a piece of glass, and under it the detail it
 * opens. Collapsed detail is `hidden="until-found"`, so find-in-page still reaches it and
 * the browser's `beforematch` opens it.
 */
export function EngagementShard({ engagement }: { engagement: Engagement }) {
  const { id, title, domain, bullets } = engagement
  const [expanded, setExpanded] = useState(false)
  const detail = useRef<HTMLDivElement>(null)
  const detailId = useId()

  // set by hand: React knows `hidden` only as a boolean, and has no `onBeforeMatch`
  useLayoutEffect(() => {
    if (expanded) detail.current!.removeAttribute('hidden')
    else detail.current!.setAttribute('hidden', 'until-found')
  }, [expanded])
  useEffect(() => {
    const el = detail.current!
    const found = () => setExpanded(true)
    el.addEventListener('beforematch', found)
    return () => el.removeEventListener('beforematch', found)
  }, [])

  return (
    <div className="engagement" data-engagement={id}>
      <button
        type="button"
        className="engagement__shard"
        style={{ '--cut': shardCut(id) } as CSSProperties}
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={() => setExpanded(open => !open)}
      >
        <span className="engagement__title">{title}</span>
        {domain && <span className="engagement__domain">{domain}</span>}
      </button>
      <div ref={detail} id={detailId} className="engagement__detail">
        <ul className="bullets">
          {bullets.map(bullet => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
