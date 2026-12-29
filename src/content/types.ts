export type InstitutionId = 'accenture' | 'troutwood' | 'jci' | 'cmu' | 'uw'

/** The social profiles shown as tiles on the hero's outer arc. */
export type SocialId = 'github' | 'linkedin' | 'medium'

/** Any of the hero's eight glass tiles: an institution or a social profile. */
export type TileId = InstitutionId | SocialId

export interface Paragraph {
  /** Short bold lead-in, run into the paragraph. */
  lead?: string
  text: string
  link?: { label: string; href: string }
}

export interface Institution {
  id: InstitutionId
  name: string
  kind: 'work' | 'education'
  role: string
  location: string
  dates: string
  paragraphs: Paragraph[]
  /** Skills applied in this role, shown as a quiet line under the paragraphs. */
  applied: string[]
  logo: string
}

export interface Certification {
  name: string
  issuer: string
  dates: string
}

export interface Project {
  title: string
  description: string
  url: string
}

export interface Post {
  title: string
  date: string
  url: string
}

export interface Contact {
  linkedin: string
  medium: string
  github: string
}
