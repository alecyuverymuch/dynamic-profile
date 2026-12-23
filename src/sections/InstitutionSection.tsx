import type { Institution } from '../content/types'
import { sectionId } from '../scroll/scrollToSection'
import { GlassPanel } from '../ui/GlassPanel'

/** One institution's part of the resume, on a glass panel. */
export function InstitutionSection({ institution }: { institution: Institution }) {
  const { id, name, role, location, dates, paragraphs, applied } = institution
  const headingId = `${sectionId(id)}-heading`
  const appliedId = `${sectionId(id)}-applied`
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
      <div className="institution__prose">
        {paragraphs.map(({ lead, text, link }) => (
          <p key={text}>
            {lead && (
              <>
                <strong>{lead}</strong>{' '}
              </>
            )}
            {text}
            {link && (
              <>
                {' '}
                <a href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              </>
            )}
          </p>
        ))}
      </div>
      <div className="institution__applied">
        <span id={appliedId}>Applied</span>
        <ul aria-labelledby={appliedId}>
          {applied.map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </GlassPanel>
  )
}
