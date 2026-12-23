import { render } from '@testing-library/react'
import * as THREE from 'three'
import { beforeEach, expect, it, vi } from 'vitest'

/**
 * Guards the capture budget: however many components ask for the glass materials, there
 * is one capture of the scene behind the glass, plus, only while tiles are drawn, one
 * scissored capture of the tiles' region for their frost.
 */
const gpu = vi.hoisted(() => ({
  /** Render targets created through useFBO by any mounted component. */
  targets: [] as object[],
  /** Every live useFrame callback. */
  frames: new Set<(state: unknown, delta: number) => void>(),
}))

vi.mock('@react-three/fiber', async () => {
  const { useEffect, useRef } = await import('react')
  const state = { size: { width: 1440, height: 900 }, viewport: { dpr: 1 } }
  return {
    useThree: (select: (s: typeof state) => unknown) => select(state),
    useFrame: (callback: (state: unknown, delta: number) => void) => {
      const latest = useRef(callback)
      latest.current = callback
      useEffect(() => {
        const run = (s: unknown, d: number) => latest.current(s, d)
        gpu.frames.add(run)
        return () => void gpu.frames.delete(run)
      }, [])
    },
  }
})

vi.mock('@react-three/drei', async () => {
  const { useEffect, useRef } = await import('react')
  const three = await import('three')
  return {
    useFBO: () => {
      const target = useRef<{ texture: object } | null>(null)
      if (!target.current) {
        target.current = { texture: {}, width: 720, height: 450, scissor: new three.Vector4(), scissorTest: false } as never
        gpu.targets.push(target.current)
      }
      return target.current
    },
    MeshTransmissionMaterial: ({ ref, name }: { ref?: (m: THREE.Material | null) => void; name?: string }) => {
      useEffect(() => {
        const material = new three.MeshPhysicalMaterial({ name })
        ref?.(material)
        return () => ref?.(null)
        // eslint-disable-next-line react-hooks/exhaustive-deps -- a mounted material is built once, like drei's
      }, [])
      return null
    },
  }
})

vi.mock('../../src/scene/glassTextures', async () => {
  const three = await import('three')
  const blank = () => new three.DataTexture(new Uint8Array(4), 1, 1)
  return { drawGrime: blank, drawWaves: blank, drawBend: blank, drawEdgeBreakup: blank }
})

import * as glass from '../../src/scene/glassMaterial'
import { useGlassMaterials } from '../../src/scene/glassContext'

type Materials = { face: THREE.Material | null; edge: THREE.Material | null }
const Capture = glass.GlassCapture

function runFrame() {
  const gl = { toneMapping: THREE.ACESFilmicToneMapping, setRenderTarget: vi.fn(), render: vi.fn() }
  const state = { gl, scene: { environment: null }, camera: {}, clock: { elapsedTime: 0 } }
  for (const frame of gpu.frames) frame(state, 1 / 60)
  return gl
}

beforeEach(() => {
  gpu.targets.length = 0
  gpu.frames.clear()
})

it('gives two components the same materials from one buffer and one capture pass', () => {
  const seen: Record<string, Materials> = {}
  function Consumer({ id }: { id: string }) {
    const got = useGlassMaterials('high')
    seen[id] = { face: got.face, edge: got.edge }
    return null
  }
  render(
    <Capture>
      <Consumer id="shards" />
      <Consumer id="hover-border" />
    </Capture>,
  )

  expect(seen.shards.face).toBeInstanceOf(THREE.Material)
  expect(seen.shards.edge).toBeInstanceOf(THREE.Material)
  expect(seen['hover-border'].face).toBe(seen.shards.face)
  expect(seen['hover-border'].edge).toBe(seen.shards.edge)

  // the scene behind the glass, and the tiles' own (unused without tiles)
  expect(gpu.targets).toHaveLength(2)
  const gl = runFrame()
  expect(gl.render).toHaveBeenCalledTimes(1)
  // bound once for the capture, released once
  expect(gl.setRenderTarget.mock.calls.map(c => c[0])).toEqual([gpu.targets[0], null])
})

it('low tier: shared materials, but no buffer and no capture pass', async () => {
  const { useStore } = await import('../../src/state/store')
  useStore.getState().setTier('low')
  try {
    const seen: Record<string, Materials> = {}
    function Consumer({ id }: { id: string }) {
      const got = useGlassMaterials('low')
      seen[id] = { face: got.face, edge: got.edge }
      return null
    }
    render(
      <Capture>
        <Consumer id="shards" />
        <Consumer id="hover-border" />
      </Capture>,
    )
    expect(seen.shards.face).toBeInstanceOf(THREE.MeshPhysicalMaterial)
    expect(seen.shards.edge).toBeInstanceOf(THREE.MeshPhysicalMaterial)
    expect(seen['hover-border']).toEqual(seen.shards)
    // nothing is refracted on this tier
    expect((seen.shards.face as THREE.MeshPhysicalMaterial).transmission).toBe(0)
    expect((seen.shards.edge as THREE.MeshPhysicalMaterial).transmission).toBe(0)

    expect(gpu.targets).toHaveLength(0)
    const gl = runFrame()
    expect(gl.render).not.toHaveBeenCalled()
    expect(gl.setRenderTarget).not.toHaveBeenCalled()
  } finally {
    useStore.getState().setTier('high')
  }
})

it('none tier: no materials, no buffer, no capture pass', async () => {
  const { useStore } = await import('../../src/state/store')
  useStore.getState().setTier('none')
  try {
    function Consumer() {
      const got = useGlassMaterials('none')
      expect(got.face).toBeNull()
      expect(got.edge).toBeNull()
      return null
    }
    render(
      <Capture>
        <Consumer />
      </Capture>,
    )
    expect(gpu.targets).toHaveLength(0)
    expect(runFrame().render).not.toHaveBeenCalled()
  } finally {
    useStore.getState().setTier('high')
  }
})

it('refuses a second capture owner nested in the first', () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect(() =>
      render(
        <Capture>
          <Capture />
        </Capture>,
      ),
    ).toThrow(/already mounted/)
  } finally {
    quiet.mockRestore()
  }
})

it('reports a second capture pass mounted beside the first', () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    render(
      <>
        <Capture />
        <Capture />
      </>,
    )
    expect(errors).toHaveBeenCalledWith(expect.stringMatching(/more than one capture pass/))
  } finally {
    errors.mockRestore()
  }
})

it('refuses to hand out materials outside the capture owner', () => {
  function Orphan() {
    useGlassMaterials('high')
    return null
  }
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect(() => render(<Orphan />)).toThrow(/GlassCapture/)
  } finally {
    quiet.mockRestore()
  }
})

it('makes tile glass on the tiles\' buffer, and keeps the tiles out of both captures', () => {
  const seen: { got?: ReturnType<typeof useGlassMaterials> } = {}
  function Consumer() {
    seen.got = useGlassMaterials('high')
    return null
  }
  render(
    <Capture>
      <Consumer />
    </Capture>,
  )
  const { makeTileGlass, captureHidden, tileRegion, face } = seen.got!
  expect(makeTileGlass).toBeTypeOf('function')
  const blank = new THREE.Texture()
  const glass = makeTileGlass!({ roughness: blank, glow: blank })
  expect(glass.face).not.toBe(glass.edge)
  // no FBO of its own
  expect(gpu.targets).toHaveLength(2)

  const tiles = new THREE.Group()
  captureHidden.add(tiles)
  tileRegion.on = true
  Object.assign(tileRegion, { x0: 0.5, y0: 0.5, x1: 0.9, y1: 1 })
  const during: { tiles: boolean; pane: boolean }[] = []
  const gl = {
    toneMapping: THREE.ACESFilmicToneMapping,
    setRenderTarget: vi.fn(),
    render: vi.fn(() => during.push({ tiles: tiles.visible, pane: face!.visible })),
  }
  for (const frame of gpu.frames) frame({ gl, scene: { environment: null }, camera: {}, clock: { elapsedTime: 0 } }, 1 / 60)
  // first the scene behind the glass, then the tiles' region with the pane's glass in it
  expect(during).toEqual([
    { tiles: false, pane: false },
    { tiles: false, pane: true },
  ])
  expect(gl.setRenderTarget.mock.calls.map(c => c[0])).toEqual([gpu.targets[0], gpu.targets[1], null])
  const tileTarget = gpu.targets[1] as unknown as { scissor: THREE.Vector4; scissorTest: boolean }
  expect(tileTarget.scissorTest).toBe(true)
  expect(tileTarget.scissor.toArray()).toEqual([360, 225, 288, 225])
  expect(tiles.visible).toBe(true)
  glass.dispose()
})
