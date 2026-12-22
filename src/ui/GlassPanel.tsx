import type { HTMLAttributes, ReactNode } from 'react'

type Props = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'aside' | 'footer'
  children: ReactNode
}

/**
 * A dark, nearly opaque slab with one clipped corner and a thin bright edge: the surface
 * resume text is read on. Its look is `.glass-panel` in index.css.
 */
export function GlassPanel({ as: Tag = 'div', className, children, ...rest }: Props) {
  return (
    <Tag className={className ? `glass-panel ${className}` : 'glass-panel'} {...rest}>
      {children}
    </Tag>
  )
}
