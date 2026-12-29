import type { ReactNode } from 'react'
import { certifications, posts, projects } from '../content/resume'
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

/** What follows the five institutions: certifications, side projects and writing. */
export function Extras() {
  return (
    <>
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
      <Extra id="projects" title="Side projects">
        <ul className="entries">
          {projects.map(({ title, description, url }) => (
            <li key={url}>
              <h3>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {title}
                </a>
              </h3>
              <p className="entries__text">{description}</p>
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
