export type InstitutionId = 'accenture' | 'troutwood' | 'jci' | 'cmu' | 'uw'

export interface Engagement {
  id: string
  title: string
  kind: 'client' | 'internal'
  domain?: string
  bullets: string[]
}

export interface Institution {
  id: InstitutionId
  name: string
  kind: 'work' | 'education'
  role: string
  location: string
  dates: string
  bullets: string[]
  engagements?: Engagement[]
  logo: string
}

export interface SkillGroup {
  label: string
  items: string[]
}

export interface Certification {
  name: string
  issuer: string
  dates: string
}

export interface Project {
  title: string
  context: string
  dates: string
  description: string
}

export interface Post {
  title: string
  url: string
}

export interface Contact {
  phone: string
  email: string
  linkedin: string
  medium: string
  resumePdf: string
}
