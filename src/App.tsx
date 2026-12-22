import './index.css'
import { institutions } from './content/resume'
import { GlassScene } from './scene/GlassScene'
import { useQualityTier } from './scene/useQualityTier'
import { sectionId } from './scroll/scrollToSection'
import { revealMode, useScrollTimeline } from './scroll/useScrollTimeline'
import { Hero } from './sections/Hero'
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
      {tier !== 'none' && <GlassScene />}
      <div className={inHero ? 'vignette vignette--in-hero' : 'vignette'} aria-hidden="true" />
      <Hero />
      {/* `data-reveal` decides how the `.section-panel`s inside become visible: see index.css. */}
      <main className="sections" data-reveal={revealMode(tier, reducedMotion)}>
        {/*
          TODO(Task 8): placeholders so that scrolling, deep links and the panel reveal can
          be built and tested. Replace each with the real section; keep the id, an h2 and
          the `section-panel` class on whatever should appear as the glass clears.
        */}
        {institutions.map(({ id, name }) => (
          <section key={id} id={sectionId(id)} className="section-panel section-stub">
            <h2>{name}</h2>
          </section>
        ))}
      </main>
    </>
  )
}
