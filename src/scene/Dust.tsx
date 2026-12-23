import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { explodeShown, fadeOut, HERO_EXIT } from './explodeShown'
import { seededRandom } from './random'

const OPACITY = 0.55

/** Loose dust lying on and just above the pane. It leaves with the glass. */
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
  // a geometry handed in as a prop is not the object's own: it is not freed on unmount
  useEffect(() => () => geometry.dispose(), [geometry])

  const points = useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>>(null)
  useFrame(() => {
    if (!points.current) return
    const fade = fadeOut(HERO_EXIT.dust, explodeShown.value)
    points.current.visible = fade > 0
    points.current.material.opacity = OPACITY * fade
  }, -2)

  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial color="#ffffff" size={0.22} transparent opacity={OPACITY} depthWrite={false} />
    </points>
  )
}
