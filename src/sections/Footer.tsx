import { contact } from '../content/resume'
import { GlassPanel } from '../ui/GlassPanel'
import { AsciiGlobe } from './AsciiGlobe'

/** Where to find him elsewhere. */
export function Footer() {
  return (
    <GlassPanel as="footer" className="site-footer">
      <AsciiGlobe />
      <div className="site-footer__contact">
        <ul>
          <li>
            <a href={contact.github} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
          </li>
          <li>
            <a href={contact.linkedin} target="_blank" rel="noopener noreferrer">
              LinkedIn
            </a>
          </li>
          <li>
            <a href={contact.medium} target="_blank" rel="noopener noreferrer">
              Medium
            </a>
          </li>
        </ul>
      </div>
    </GlassPanel>
  )
}
