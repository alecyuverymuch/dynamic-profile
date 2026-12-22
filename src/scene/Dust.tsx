import { useMemo } from 'react'
import * as THREE from 'three'
import { seededRandom } from './random'

/** Loose dust lying on and just above the pane. */
export function Dust() {
  const geometry = useMemo(() => {
    const random = seededRandom(7)
    const count = 900
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (random() - 0.5) * 190
      positions[i * 3 + 1] = (random() - 0.5) * 110
      positions[i * 3 + 2] = -2.2 + random() * 5
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return g
  }, [])

  return (
    <points geometry={geometry}>
      <pointsMaterial color="#ffffff" size={0.22} transparent opacity={0.55} depthWrite={false} />
    </points>
  )
}
