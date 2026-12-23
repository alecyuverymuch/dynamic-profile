import * as THREE from 'three'
import { institutions } from '../content/resume'
import { SOCIALS } from '../content/socials'
import type { TileMaps } from './glassContext'
import { CRACK } from './tileFracture'

/** The logo maps: `size` pixels across the whole tile, the logo drawn at `share` of it. */
export const LOGO = { size: 256, share: 0.56 }

const socialSvg = (path: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${path}"/></svg>`

/** The eight tiles' logos as SVG source, in `glassTilePlaces` order. */
export function tileLogoSources(): Promise<string>[] {
  return [
    ...institutions.map(({ logo }) =>
      fetch(`${import.meta.env.BASE_URL}${logo.replace(/^\//, '')}`).then(r => {
        if (!r.ok) throw new Error(`logo ${logo}: ${r.status}`)
        return r.text()
      }),
    ),
    ...SOCIALS.map(({ path }) => Promise.resolve(socialSvg(path))),
  ]
}

/**
 * The logo as a white mask on transparent, the size of the whole tile. The SVG is given
 * a pixel size first, so it is rasterised at the size it is drawn, not scaled up.
 */
export async function logoMask(svg: string): Promise<HTMLCanvasElement> {
  const { size, share } = LOGO
  const drawn = Math.round(size * share)
  const sized = svg.replace(/<svg\b(?![^>]*\bwidth=)/, `<svg width="${drawn}" height="${drawn}"`)
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const g = canvas.getContext('2d')!
    const at = (size - drawn) / 2
    g.drawImage(image, at, at, drawn, drawn)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, size, size)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** A map over the tile's face: the slab's faces carry tile space (-1..1) as their UVs. */
function faceTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.repeat.set(0.5, 0.5)
  texture.offset.set(0.5, 0.5)
  return texture
}

/**
 * The tile's roughness (the frost everywhere, full roughness on the etched logo; three
 * reads green) and glow (the logo, white on black) maps.
 */
export function tileMaps(mask: HTMLCanvasElement): TileMaps {
  const { size } = LOGO
  const rough = document.createElement('canvas')
  rough.width = rough.height = size
  const g = rough.getContext('2d')!
  const frost = Math.round(CRACK.frost * 255)
  g.fillStyle = `rgb(${frost},${frost},${frost})`
  g.fillRect(0, 0, size, size)
  g.drawImage(mask, 0, 0)

  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = glowCanvas.height = size
  const k = glowCanvas.getContext('2d')!
  k.fillStyle = '#000000'
  k.fillRect(0, 0, size, size)
  k.drawImage(mask, 0, 0)
  const glow = faceTexture(glowCanvas)
  glow.colorSpace = THREE.SRGBColorSpace
  return { roughness: faceTexture(rough), glow }
}
