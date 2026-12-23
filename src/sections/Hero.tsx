import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react'
import { summary } from '../content/resume'
import { HERO_EXIT } from '../scene/explodeShown'
import { IconRing } from '../scene/IconRing'
import { heroPixels, type HeroPixels } from '../scene/layout'
import { useStore } from '../state/store'
import { DownloadButton } from '../ui/DownloadButton'
import { SocialLinks } from '../ui/SocialLinks'
import { revealMode } from '../scroll/useScrollTimeline'
import { FALLBACK_PORTRAIT_SIZE, FALLBACK_SIZE } from './fallbackStill'

declare global {
  interface Window {
    /** DEV only: the name's ink box at rest, in CSS pixels. */
    __nameBox?: HeroPixels['name']
    /** DEV only: the impact point, in CSS pixels. */
    __impact?: HeroPixels['impact']
  }
}

const FALLBACK_IMAGE = `${import.meta.env.BASE_URL}hero-fallback.jpg`
const FALLBACK_PORTRAIT = `${import.meta.env.BASE_URL}hero-fallback-portrait.jpg`

type Size = { width: number; height: number }

/** The size of an element's box, kept current as it is resized. Null until measured. */
function useElementSize(): [(el: HTMLElement | null) => void, Size | null] {
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(() => {
    if (!el) return
    const measure = () => {
      const { width, height } = el.getBoundingClientRect()
      setSize(old => (old && old.width === width && old.height === height ? old : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  return [setEl, el ? size : null]
}

/**
 * Where the summary line, the download link and the social links go: under the name, starting at its left
 * edge, and below anything the name can cover when the pane tilts. Beside the ring the
 * layout leaves room for one row, so the links follow the line, and the row may run on
 * past the name, below the ring. Under the ring the line wraps within the name's width and
 * the links go below it.
 */
function introPlacement(at: HeroPixels, stage: Size) {
  const fontSize = Math.min(19, Math.max(14, at.tileSize * 0.215))
  const left = Math.max(16, at.name.left)
  const room = stage.width - left - 16
  const beside = at.name.right < at.impact.x - at.ringRadius
  const nameWidth = at.name.right - left
  // about the width of the line on one row, plus the link, the social marks and the gaps
  const width = beside ? Math.max(nameWidth, fontSize * 40 + 370) : Math.max(nameWidth, 340)
  return {
    className: beside ? 'hero__intro hero__intro--placed hero__intro--row' : 'hero__intro hero__intro--placed',
    style: { left, top: at.nameReach.bottom + 8, width: Math.min(room, width), fontSize },
  }
}

/**
 * The first screen: the name (drawn by the glass scene, or part of the still image), the
 * summary line, the download link and the social links under it, and the five institution tiles. On the `high` and `low` tiers the
 * tiles ring the impact point, in a layer that covers exactly the canvas's box; on the
 * `none` tier they are a static row under the still image.
 *
 * On the live tiers without reduced motion the section is 220vh tall (`.hero--scroll`): that
 * height is the scroll range of the explosion (`useScrollTimeline`). The summary line
 * stays fixed on screen, fades as `--explode` rises (index.css, from `HERO_EXIT.stage`)
 * and is inert once it is gone; scrolling back restores it. The tiles are not in that
 * layer: they fly to the section panels (`useIconDock`), and stay mounted throughout.
 */
export function Hero() {
  const tier = useStore(s => s.tier)
  const reducedMotion = useStore(s => s.reducedMotion)
  const [stageRef, stage] = useElementSize()
  const at = useMemo(() => stage && heroPixels(stage), [stage])
  const live = tier !== 'none'
  const scrolls = live && !reducedMotion
  const gone = useStore(s => s.explode >= HERO_EXIT.stage[1]) && scrolls
  const mode = revealMode(tier, reducedMotion)
  const intro = at && stage && introPlacement(at, stage)

  // a tile that can no longer be pointed at is not hovered
  useEffect(() => {
    if (gone) useStore.getState().setHovered(null)
  }, [gone])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__nameBox = live ? at?.name : undefined
    window.__impact = live ? at?.impact : undefined
  }, [at, live])

  return (
    // the page's banner landmark: the name, the summary and the way into each section
    <header id="hero" className={scrolls ? 'hero hero--scroll' : 'hero'} data-tier={tier}>
      {!live && (
        // a portrait screen gets a still composed for portrait (ring above the name), so
        // the name is never cropped; see index.css
        <picture className="hero__picture">
          <source
            media="(orientation: portrait)"
            srcSet={FALLBACK_PORTRAIT}
            width={FALLBACK_PORTRAIT_SIZE.width}
            height={FALLBACK_PORTRAIT_SIZE.height}
          />
          <img className="hero__fallback" data-hero-fallback src={FALLBACK_IMAGE} alt="" width={FALLBACK_SIZE.width} height={FALLBACK_SIZE.height} />
        </picture>
      )}
      <h1 className="sr-only">Alec Yu</h1>
      {live ? (
        <>
          {/* Same box as the canvas: fixed to the viewport, or the hero's own under reduced motion. */}
          <div
            ref={stageRef}
            className={reducedMotion ? 'hero-stage hero-stage--in-hero' : 'hero-stage'}
            inert={gone}
            style={{ '--exit-from': HERO_EXIT.stage[0], '--exit-to': HERO_EXIT.stage[1] } as CSSProperties}
          >
            {intro && (
              <div className={intro.className} style={intro.style}>
                <p className="hero__summary" data-hero-summary>
                  {summary}
                </p>
                <div className="hero__actions">
                  <DownloadButton />
                  <SocialLinks />
                </div>
              </div>
            )}
          </div>
          {/* not in the stage: the tiles outlive the summary line, and leave the fixed layer to dock */}
          {at && <IconRing at={at} mode={mode} />}
        </>
      ) : (
        <div className="hero__tiles" data-hero-tiles>
          <div className="hero__intro">
            <p className="hero__summary" data-hero-summary>
              {summary}
            </p>
            <div className="hero__actions">
              <DownloadButton />
              <SocialLinks />
            </div>
          </div>
          <IconRing mode={mode} />
        </div>
      )}
    </header>
  )
}
