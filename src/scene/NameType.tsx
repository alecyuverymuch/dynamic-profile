import { useEffect, useState } from 'react'
import * as THREE from 'three'

/** Declared in index.css; self-hosted. */
export const NAME_FONT = '900 560px "Archivo Black", "Arial Black", Impact, system-ui'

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
 * `position` and `scale` come from `namePlacement(heroLayout(size))`.
 */
export function NameType({ position, scale }: { position: [number, number, number]; scale: number }) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null)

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

  if (!texture) return null
  return (
    <mesh name="name-type" position={position} scale={scale}>
      <planeGeometry args={[96, 48]} />
      <meshBasicMaterial map={texture} alphaTest={0.5} color="#b9c2c0" />
    </mesh>
  )
}
