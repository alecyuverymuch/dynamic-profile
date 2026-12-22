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

/** Slopes of a tileable height field made of a few sine waves, scaled so the steepest is 1. */
function waveSlopes(n: number, seed: number, bands: { count: number; maxK: number; minK?: number; weight: number }[]) {
  const random = seededRandom(seed)
  const waves = bands.flatMap(band =>
    Array.from({ length: band.count }, () => {
      let kx = 0
      let ky = 0
      while (Math.hypot(kx, ky) < (band.minK ?? 1) || Math.hypot(kx, ky) > band.maxK) {
        kx = Math.round((random() - 0.5) * 2 * band.maxK)
        ky = Math.round((random() - 0.5) * 2 * band.maxK)
      }
      // equal slope per wave within a band, whatever its frequency
      return { kx, ky, phase: random() * Math.PI * 2, amplitude: (band.weight * (0.6 + random() * 0.4)) / Math.hypot(kx, ky) }
    }),
  )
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
  for (let i = 0; i < slopes.length; i++) slopes[i] /= steepest
  return slopes
}

function tiling(data: Uint8Array, n: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/**
 * A tileable normal map of long, shallow waves: the slight unevenness of a real pane's
 * surface. It wobbles what the glass reflects at the cost of one texture read.
 */
export function drawWaves(): THREE.DataTexture {
  const n = 256
  const slopes = waveSlopes(n, 431, [{ count: 7, maxK: 3, weight: 1 }])
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const dx = slopes[i * 2]
    const dy = slopes[i * 2 + 1]
    const inv = 1 / Math.hypot(dx, dy, 1)
    data[i * 4] = Math.round((-dx * inv * 0.5 + 0.5) * 255)
    data[i * 4 + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255)
    data[i * 4 + 2] = Math.round((inv * 0.5 + 0.5) * 255)
    data[i * 4 + 3] = 255
  }
  const texture = tiling(data, n)
  texture.repeat.set(0.02, 0.02)
  return texture
}

/**
 * Slopes of the pane's uneven thickness, in red and green (0.5 is flat): broad swells
 * that curve a letter's edge across a shard, plus a finer ripple that makes it wobble.
 * Read by the face shader to tilt the refracting normal only.
 */
export function drawBend(): THREE.DataTexture {
  const n = 256
  const slopes = waveSlopes(n, 2917, [
    { count: 5, maxK: 3, weight: 1 },
    { count: 6, minK: 4, maxK: 8, weight: 0.6 },
  ])
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = Math.round((slopes[i * 2] * 0.5 + 0.5) * 255)
    data[i * 4 + 1] = Math.round((slopes[i * 2 + 1] * 0.5 + 0.5) * 255)
    data[i * 4 + 2] = 128
    data[i * 4 + 3] = 255
  }
  return tiling(data, n)
}

/**
 * Tileable blotches for the fracture faces. Red: how rough that stretch of the break is
 * (most of a real break is glassy, with hackly patches). Green: an unrelated field the
 * edge shader thresholds to place the green leak of the thicker faces.
 */
export function drawEdgeBreakup(): THREE.DataTexture {
  const n = 128
  const random = seededRandom(6113)
  const field = (count: number, maxK: number) => {
    const waves = Array.from({ length: count }, () => ({
      kx: Math.round((random() - 0.5) * 2 * maxK),
      ky: Math.round((random() - 0.5) * 2 * maxK),
      phase: random() * Math.PI * 2,
    }))
    const out = new Float32Array(n * n)
    let lo = Infinity
    let hi = -Infinity
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let v = 0
        for (const w of waves) v += Math.cos(2 * Math.PI * ((w.kx * x + w.ky * y) / n) + w.phase)
        out[y * n + x] = v
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo)
    return out
  }
  const rough = field(9, 6)
  const leak = field(9, 5)
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    // push roughness toward the ends: long smooth runs, short rough patches
    const r = Math.min(1, Math.max(0, (rough[i] - 0.52) / 0.2))
    data[i * 4] = Math.round(r * r * (3 - 2 * r) * 255)
    data[i * 4 + 1] = Math.round(leak[i] * 255)
    data[i * 4 + 2] = 0
    data[i * 4 + 3] = 255
  }
  return tiling(data, n)
}
