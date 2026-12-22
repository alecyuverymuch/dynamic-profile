import type { Institution } from '../content/types'
import { sectionId } from '../scroll/scrollToSection'
import { GlassPanel } from '../ui/GlassPanel'
import { EngagementShard } from './EngagementShard'

/** One institution's part of the resume, on a glass panel. */
export function InstitutionSection({ institution }: { institution: Institution }) {
  const { id, name, role, location, dates, bullets, engagements } = institution
  const headingId = `${sectionId(id)}-heading`
  return (
    <GlassPanel as="section" className="section-panel institution" id={sectionId(id)} aria-labelledby={headingId}>
      {/* where the hero's tile for this institution docks */}
      <span className="institution__dock" data-dock={id} aria-hidden="true" />
      <header className="institution__header">
        {/* focusable so that scrollToSection can hand it the keyboard */}
        <h2 id={headingId} tabIndex={-1}>
          {name}
        </h2>
        <p className="institution__role">{role}</p>
        <p className="institution__meta">
          <span>{location}</span>
          <span>{dates}</span>
        </p>
      </header>
      <ul className="bullets institution__bullets">
        {bullets.map(bullet => (
          <li key={bullet}>{bullet}</li>
        ))}
      </ul>
      {engagements && (
        <div className="engagements">
          {engagements.map(engagement => (
            <EngagementShard key={engagement.id} engagement={engagement} />
          ))}
        </div>
      )}
    </GlassPanel>
  )
}
