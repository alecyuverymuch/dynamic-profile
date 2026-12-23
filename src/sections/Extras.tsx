import type { ReactNode } from 'react'
import { certifications, posts, skills } from '../content/resume'
import { GlassPanel } from '../ui/GlassPanel'

/** A lighter panel than an institution's: no dock, a smaller heading. */
function Extra({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const headingId = `section-${id}-heading`
  return (
    <GlassPanel as="section" className="section-panel extra" id={`section-${id}`} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {children}
    </GlassPanel>
  )
}

/** What follows the five institutions: skills, certifications and writing. */
export function Extras() {
  return (
    <>
      <Extra id="skills" title="Skills">
        <dl className="skills">
          {skills.map(({ label, items }) => (
            <div key={label} className="skills__group">
              <dt>{label}</dt>
              <dd>
                <ul>
                  {items.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
      </Extra>
      <Extra id="certifications" title="Certifications">
        <ul className="entries">
          {certifications.map(({ name, issuer, dates }) => (
            <li key={name}>
              <h3>{name}</h3>
              <p className="entries__meta">
                <span>{issuer}</span>
                <span>{dates}</span>
              </p>
            </li>
          ))}
        </ul>
      </Extra>
      <Extra id="writing" title="Writing">
        <ul className="posts">
          {posts.map(({ title, date, url }) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {title}
              </a>
              <span className="posts__date">{date}</span>
            </li>
          ))}
        </ul>
      </Extra>
    </>
  )
}
