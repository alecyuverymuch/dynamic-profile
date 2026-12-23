import { isLand } from './land'

/** A monospace cell is about half as wide as it is tall (line-height 1.2 in index.css). */
const CELL_ASPECT = 0.5
/** Characters from the dark side to the lit side. Land is drawn much denser than sea. */
const SEA = '....:'
const LAND = '*%#@@'
/** The view looks down on the globe from this latitude, and at angle 0 faces this longitude. */
const VIEW_LAT = (18 * Math.PI) / 180
const VIEW_LON = -75
/** Angles are rounded to tenths of a degree, so that a whole turn gives the same frame. */
const STEPS = 3600
/** Towards the light: up, left and in front. */
const LIGHT = [-0.5, 0.45, 0.74]

/** What a cell inside the sphere sees at angle 0; none of it changes as the globe turns. */
interface Cell {
  lat: number
  lon: number
  /** index into SEA and LAND */
  shade: number
}

/** One entry a cell, row by row; null outside the sphere. */
const geometry = new Map<string, (Cell | null)[]>()

function project(cols: number, rows: number): (Cell | null)[] {
  const key = `${cols}x${rows}`
  let cells = geometry.get(key)
  if (cells) return cells
  cells = []
  // in cell heights
  const radius = Math.min(cols * CELL_ASPECT, rows) / 2
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = ((col + 0.5 - cols / 2) * CELL_ASPECT) / radius
      const y = (rows / 2 - row - 0.5) / radius
      const zz = 1 - x * x - y * y
      if (zz <= 0) {
        cells.push(null)
        continue
      }
      const z = Math.sqrt(zz)
      // tip the view ray back into the globe's own frame
      const up = y * Math.cos(VIEW_LAT) + z * Math.sin(VIEW_LAT)
      const front = z * Math.cos(VIEW_LAT) - y * Math.sin(VIEW_LAT)
      const lambert = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2])
      cells.push({
        lat: (Math.asin(Math.max(-1, Math.min(1, up))) * 180) / Math.PI,
        lon: VIEW_LON + (Math.atan2(x, front) * 180) / Math.PI,
        shade: Math.min(SEA.length - 1, Math.floor(lambert * SEA.length)),
      })
    }
  }
  geometry.set(key, cells)
  return cells
}

/**
 * The globe turned east by `angle` radians: `rows` lines of `cols` characters, spaces
 * outside the sphere.
 */
export function renderGlobeFrame(angle: number, cols: number, rows: number): string {
  const step = ((Math.round((angle / (2 * Math.PI)) * STEPS) % STEPS) + STEPS) % STEPS
  const turn = (step * 360) / STEPS
  const cells = project(cols, rows)
  let frame = ''
  for (let i = 0; i < cells.length; i++) {
    if (i > 0 && i % cols === 0) frame += '\n'
    const cell = cells[i]
    frame += cell ? (isLand(cell.lat, cell.lon - turn) ? LAND : SEA)[cell.shade] : ' '
  }
  return frame
}
