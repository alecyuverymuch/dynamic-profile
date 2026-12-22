import { useStore } from '../state/store'

/** The dark, blurred mirror the glass lies on. */
export function Backing() {
  // The low tier has no film grain to hide banding in this slow, dark gradient.
  const dither = useStore(s => s.tier === 'low')
  return (
    <mesh position={[0, 0, -3]}>
      <planeGeometry args={[400, 400]} />
      <meshStandardMaterial
        key={dither ? 'dithered' : 'plain'}
        color="#3a4446"
        metalness={1}
        roughness={0.32}
        dithering={dither}
      />
    </mesh>
  )
}
