import { contact } from '../content/resume'
import { DownloadButton } from '../ui/DownloadButton'
import { GlassPanel } from '../ui/GlassPanel'

/** `+1-414-915-9858` as it is read (`+1 414 915 9858`) and as it is dialled. */
const PHONE_TEXT = contact.phone.replaceAll('-', ' ')
const PHONE_HREF = `tel:${contact.phone.replace(/[^+\d]/g, '')}`

/** How to get in touch, and the resume to take away. */
export function Footer() {
  return (
    <GlassPanel as="footer" className="site-footer">
      {/* where the globe goes */}
      <div className="footer-globe" aria-hidden="true" />
      <div className="site-footer__contact">
        <ul>
          <li>
            <a href={`mailto:${contact.email}`}>{contact.email}</a>
          </li>
          <li>
            <a href={PHONE_HREF}>{PHONE_TEXT}</a>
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
        <DownloadButton />
      </div>
    </GlassPanel>
  )
}
