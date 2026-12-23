import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { explodeShown, lampLevel } from './explodeShown'

/**
 * The room the glass and the mirror reflect: near-black with a long strip light above,
 * a vertical strip on the left, a soft box lower right and a faint fill from the front.
 */
const ROOM_FRAGMENT = /* glsl */ `
  varying vec3 v;
  float box(vec2 p, vec2 centre, vec2 half_, float soft) {
    vec2 d = abs(p - centre) - half_;
    return smoothstep(soft, 0., max(d.x, d.y));
  }
  void main() {
    vec3 c = vec3(.012, .016, .018);
    c += 9. * smoothstep(.02, .0, abs(v.y - .55)) * smoothstep(.9, .2, abs(v.x));
    c += 6. * smoothstep(.015, .0, abs(v.x + .6)) * smoothstep(.7, .1, abs(v.y));
    c += 5. * smoothstep(.965, .99, dot(v, normalize(vec3(.7, -.35, .6)))) * vec3(.8, .95, 1.);
    c += .25 * smoothstep(.2, 1., v.z) * vec3(.5, .62, .66);

    // In front, where a resting pane looks: a dim window with a mullion and a small
    // panel low on the right. Their hard borders land differently on every tilted shard.
    if (v.z > .25) {
      vec2 w = v.xy / v.z;
      float window = box(w, vec2(.13, .31), vec2(.21, .12), .012);
      window *= 1. - .9 * smoothstep(.014, .006, abs(w.x - .08));
      c += .5 * window * vec3(.72, .9, .95);
      c += .38 * box(w, vec2(.33, -.27), vec2(.07, .045), .01) * vec3(.9, .95, 1.);
    }
    // Behind the pane, where the steep fracture faces look: short tubes for glints and an
    // uneven green wash, so a thick edge is green in places and dark in others.
    if (v.z < -.25) {
      vec2 b = v.xy / -v.z;
      c += 3.5 * box(b, vec2(-.2, .14), vec2(.3, .012), .008);
      c += 3. * box(b, vec2(.24, -.26), vec2(.011, .2), .008);
      c += 2.5 * box(b, vec2(-.5, -.42), vec2(.16, .01), .008) * vec3(.8, 1., .9);
      float wash = .5 + .5 * sin(b.x * 7. + b.y * 4.3 + 1.2) * sin(b.y * 6.1 - b.x * 2.7);
      c += .26 * wash * wash * vec3(.3, .85, .6);
    }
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

const KEY_INTENSITY = 1500
const FILL_INTENSITY = 600

/** Environment map plus the two point lights. Light 1 follows the smoothed pointer. */
export function Lighting({ pointer }: { pointer: RefObject<{ x: number; y: number }> }) {
  const gl = useThree(s => s.gl)
  const scene = useThree(s => s.scene)
  const key = useRef<THREE.PointLight>(null)
  const fill = useRef<THREE.PointLight>(null)

  useLayoutEffect(() => {
    const target = buildRoomEnvironment(gl)
    // the scene is three.js's, not React state: setting its environment is what this hook is for
    // eslint-disable-next-line react/immutability
    scene.environment = target.texture
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])

  useFrame(() => {
    key.current?.position.set(-40 + pointer.current.x * 60, 30 - pointer.current.y * 40, 60)
    // with the glass gone the lamps' pools on the backing would read as glows behind the
    // sections: they go out as it clears, and come back on the way up (HERO_EXIT.lamps)
    const dim = lampLevel(explodeShown.value)
    if (key.current) key.current.intensity = KEY_INTENSITY * dim
    if (fill.current) fill.current.intensity = FILL_INTENSITY * dim
  }, -2)

  return (
    <>
      <pointLight ref={key} color="#9fd3d6" intensity={KEY_INTENSITY} decay={2} position={[-40, 30, 60]} />
      <pointLight ref={fill} color="#ffffff" intensity={FILL_INTENSITY} decay={2} position={[50, -20, 50]} />
    </>
  )
}
