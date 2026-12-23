import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { explodeShown, fadeOut, HERO_EXIT } from './explodeShown'

declare global {
  interface Window {
    /** DEV only: the name's opacity as last drawn (0 once it has dimmed out). */
    __nameOpacity?: number
  }
}

/** Declared in index.css; self-hosted. */
export const NAME_FONT = '900 560px "Archivo Black", "Arial Black", Impact, system-ui'

const ALPHA_TEST = 0.5
const NAME_COLOR = '#b9c2c0'
/** Frames drawn with the fading material first (see NameType). */
const WARM_FRAMES = 2

function drawName(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const g = canvas.getContext('2d')!
  g.fillStyle = '#f3f6f5'
  g.font = NAME_FONT
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // placed so the ink is centred on the canvas: layout.ts NAME_INK is this ink's size
  g.fillText('ALEC', 1034, 297)
  g.fillText('YU', 1034, 767)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/**
 * The owner's name in huge type, lying on the mirror so the shards bend and offset it.
 * `position` and `scale` come from `namePlacement(heroLayout(size))`. It dims out as the
 * glass lifts off it (`HERO_EXIT.name`), well before the first section arrives.
 */
export function NameType({ position, scale }: { position: [number, number, number]; scale: number }) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null)
  const mesh = useRef<THREE.Mesh>(null)
  /** Frames drawn so far; the first ones warm up the fading material. */
  const frames = useRef(0)

  // Two materials, both kept alive so that neither shader is ever thrown away: the opaque
  // cut-out it always was at rest, and a blended one for the fade. An opaque material's
  // shader forces alpha to 1, so switching one material's `transparent` would recompile
  // mid-scroll, a visible hitch.
  const materials = useMemo(() => {
    if (!texture) return null
    const solid = new THREE.MeshBasicMaterial({ map: texture, alphaTest: ALPHA_TEST, color: NAME_COLOR })
    const fading = solid.clone()
    fading.transparent = true
    return { solid, fading }
  }, [texture])
  useEffect(
    () => () => {
      materials?.solid.dispose()
      materials?.fading.dispose()
    },
    [materials],
  )

  useFrame(() => {
    if (!mesh.current || !materials) return
    const opacity = fadeOut(HERO_EXIT.name, explodeShown.value)
    if (import.meta.env.DEV) window.__nameOpacity = opacity
    mesh.current.visible = opacity > 0
    // the first frames draw the fading material at full strength, so that its shader is
    // compiled during loading rather than when the fade begins
    const warming = frames.current++ < WARM_FRAMES
    const material = opacity < 1 || warming ? materials.fading : materials.solid
    mesh.current.material = material
    // a three.js material, mutated in the frame loop by design; React never reads it
    // eslint-disable-next-line react/immutability
    material.opacity = opacity
    material.alphaTest = ALPHA_TEST * opacity
  }, -2)

  useEffect(() => {
    let alive = true
    let drawn: THREE.CanvasTexture | null = null
    const draw = () => {
      if (!alive) return
      drawn = drawName()
      setTexture(drawn)
    }
    // Draw with the fallback stack if the face cannot be loaded.
    document.fonts.load(NAME_FONT, 'ALECYU').then(draw, draw)
    return () => {
      alive = false
      drawn?.dispose()
    }
  }, [])

  if (!texture || !materials) return null
  return (
    <mesh ref={mesh} name="name-type" position={position} scale={scale} material={materials?.solid}>
      <planeGeometry args={[96, 48]} />
    </mesh>
  )
}
