import { contact } from '../content/resume'

/** The resume as a PDF file, saved rather than opened. Used in the hero and the footer. */
export function DownloadButton() {
  return (
    <a className="download-button" href={contact.resumePdf} download>
      Download resume (PDF)
    </a>
  )
}
