import './index.css'
import { institutions } from './content/resume'
import type { CSSProperties } from 'react'
import { CanvasBoundary } from './scene/CanvasBoundary'
import { HERO_EXIT } from './scene/explodeShown'
import { GlassScene } from './scene/GlassScene'
import { useQualityTier } from './scene/useQualityTier'
import { revealMode, useScrollTimeline } from './scroll/useScrollTimeline'
import { Extras } from './sections/Extras'
import { Footer } from './sections/Footer'
import { Hero } from './sections/Hero'
import { InstitutionSection } from './sections/InstitutionSection'
import { useStore } from './state/store'

export default function App() {
  const tier = useQualityTier()
  const reducedMotion = useStore(s => s.reducedMotion)
  useScrollTimeline()
  // With no canvas, or under reduced motion, the backdrop belongs to the hero and
  // scrolls away with it; otherwise it stays fixed behind the whole page.
  const inHero = tier === 'none' || reducedMotion

  return (
    <>
      {tier !== 'none' && (
        <CanvasBoundary>
          <GlassScene />
        </CanvasBoundary>
      )}
      <div className={inHero ? 'vignette vignette--in-hero' : 'vignette'} aria-hidden="true" />
      <Hero />
      {/* `data-reveal` decides how the `.section-panel`s inside become visible: see index.css. */}
      <main
        className="sections"
        data-reveal={revealMode(tier, reducedMotion)}
        style={{ '--panels-from': HERO_EXIT.panels[0], '--panels-to': HERO_EXIT.panels[1] } as CSSProperties}
      >
        {institutions.map(institution => (
          <InstitutionSection key={institution.id} institution={institution} />
        ))}
        <Extras />
      </main>
      <Footer />
    </>
  )
}
