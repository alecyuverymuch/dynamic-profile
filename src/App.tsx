import './index.css'
import { GlassScene } from './scene/GlassScene'
import { useQualityTier } from './scene/useQualityTier'
import { Hero } from './sections/Hero'
import { useStore } from './state/store'

export default function App() {
  const tier = useQualityTier()
  const reducedMotion = useStore(s => s.reducedMotion)
  // With no canvas, or under reduced motion, the backdrop belongs to the hero and
  // scrolls away with it; otherwise it stays fixed behind the whole page.
  const inHero = tier === 'none' || reducedMotion

  return (
    <>
      {tier !== 'none' && <GlassScene />}
      <div className={inHero ? 'vignette vignette--in-hero' : 'vignette'} aria-hidden="true" />
      <Hero />
    </>
  )
}
