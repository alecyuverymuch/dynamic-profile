import './index.css'
import { GlassScene } from './scene/GlassScene'
import { useQualityTier } from './scene/useQualityTier'
import { useStore } from './state/store'

const FALLBACK_IMAGE = `${import.meta.env.BASE_URL}hero-fallback.jpg`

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
      <section id="hero" className="hero" data-tier={tier}>
        {tier === 'none' && (
          <img className="hero__fallback" data-hero-fallback src={FALLBACK_IMAGE} alt="" width={1920} height={1080} />
        )}
        <h1 className="sr-only">Alec Yu</h1>
        {/*
          TASK 5 MOUNT POINT: on the `none` tier the five institution icon tiles go here as
          a static row beneath the still image (no 3D ring without a canvas). Render the
          row inside this element; it is absent on the other tiers.
        */}
        {tier === 'none' && <div className="hero__tiles" data-hero-tiles />}
      </section>
    </>
  )
}
