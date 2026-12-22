import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'

/**
 * The room the glass and the mirror reflect: near-black with a long strip light above,
 * a vertical strip on the left, a soft box lower right and a faint fill from the front.
 */
const ROOM_FRAGMENT = /* glsl */ `
  varying vec3 v;
  void main() {
    vec3 c = vec3(.012, .016, .018);
    c += 9. * smoothstep(.02, .0, abs(v.y - .55)) * smoothstep(.9, .2, abs(v.x));
    c += 6. * smoothstep(.015, .0, abs(v.x + .6)) * smoothstep(.7, .1, abs(v.y));
    c += 5. * smoothstep(.965, .99, dot(v, normalize(vec3(.7, -.35, .6)))) * vec3(.8, .95, 1.);
    c += .25 * smoothstep(.2, 1., v.z) * vec3(.5, .62, .66);
    gl_FragColor = vec4(c, 1.);
  }
`
const ROOM_VERTEX = /* glsl */ `
  varying vec3 v;
  void main() {
    v = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

function buildRoomEnvironment(gl: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const room = new THREE.Scene()
  const geometry = new THREE.SphereGeometry(100, 48, 24)
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: ROOM_VERTEX,
    fragmentShader: ROOM_FRAGMENT,
  })
  room.add(new THREE.Mesh(geometry, material))
  const pmrem = new THREE.PMREMGenerator(gl)
  const target = pmrem.fromScene(room, 0.01)
  pmrem.dispose()
  geometry.dispose()
  material.dispose()
  return target
}

/** Environment map plus the two point lights. Light 1 follows the smoothed pointer. */
export function Lighting({ pointer }: { pointer: RefObject<{ x: number; y: number }> }) {
  const gl = useThree(s => s.gl)
  const scene = useThree(s => s.scene)
  const key = useRef<THREE.PointLight>(null)

  useLayoutEffect(() => {
    const target = buildRoomEnvironment(gl)
    scene.environment = target.texture
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])

  useFrame(() => {
    key.current?.position.set(-40 + pointer.current.x * 60, 30 - pointer.current.y * 40, 60)
  }, -2)

  return (
    <>
      <pointLight ref={key} color="#9fd3d6" intensity={1500} decay={2} position={[-40, 30, 60]} />
      <pointLight color="#ffffff" intensity={600} decay={2} position={[50, -20, 50]} />
    </>
  )
}
