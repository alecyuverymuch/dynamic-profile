import * as THREE from 'three'
import { seededRandom } from './random'

/**
 * Dust specks and hairline scratches, used as a roughness map so the glass is not perfectly
 * clean. The ground is pure black: clean glass has zero roughness, which lets the
 * transmission shader skip its blur sampling everywhere but on the specks and scratches.
 */
export function drawGrime(): THREE.CanvasTexture {
  const n = 1024
  const random = seededRandom(1213)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const g = canvas.getContext('2d')!
  g.fillStyle = '#000000'
  g.fillRect(0, 0, n, n)
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(255,255,255,${random() * 0.7})`
    const r = random() * 1.6
    g.beginPath()
    g.arc(random() * n, random() * n, r, 0, 7)
    g.fill()
  }
  g.lineCap = 'round'
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.15 + random() * 0.5})`
    g.lineWidth = 0.4 + random() * 0.9
    const x = random() * n
    const y = random() * n
    const a = random() * 7
    const l = 20 + random() * 160
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(
      x + Math.cos(a) * l * 0.5 + (random() - 0.5) * 30,
      y + Math.sin(a) * l * 0.5 + (random() - 0.5) * 30,
      x + Math.cos(a) * l,
      y + Math.sin(a) * l,
    )
    g.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(0.035, 0.035)
  texture.anisotropy = 8
  return texture
}

/**
 * A tileable normal map of long, shallow waves: the slight unevenness of a real pane.
 * It bends what is seen through the glass and what it reflects, at the cost of one
 * texture read (the material's own noise-based distortion is far too slow full-screen).
 */
export function drawWaves(): THREE.DataTexture {
  const n = 256
  const random = seededRandom(431)
  const waves = Array.from({ length: 7 }, () => {
    const kx = Math.round((random() - 0.5) * 6)
    const ky = Math.round((random() - 0.5) * 6)
    return { kx: kx === 0 && ky === 0 ? 1 : kx, ky, phase: random() * Math.PI * 2, amplitude: 0.4 + random() * 0.6 }
  })
  const slopes = new Float32Array(n * n * 2)
  let steepest = 0
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let dx = 0
      let dy = 0
      for (const w of waves) {
        const c = Math.cos(2 * Math.PI * ((w.kx * x) / n + (w.ky * y) / n) + w.phase) * w.amplitude
        dx += c * w.kx
        dy += c * w.ky
      }
      slopes[(y * n + x) * 2] = dx
      slopes[(y * n + x) * 2 + 1] = dy
      steepest = Math.max(steepest, Math.hypot(dx, dy))
    }
  }
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const dx = slopes[i * 2] / steepest
    const dy = slopes[i * 2 + 1] / steepest
    const inv = 1 / Math.hypot(dx, dy, 1)
    data[i * 4] = Math.round((-dx * inv * 0.5 + 0.5) * 255)
    data[i * 4 + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255)
    data[i * 4 + 2] = Math.round((inv * 0.5 + 0.5) * 255)
    data[i * 4 + 3] = 255
  }
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.repeat.set(0.02, 0.02)
  texture.needsUpdate = true
  return texture
}
