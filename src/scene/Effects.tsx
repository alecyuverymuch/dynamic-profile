import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { Effect, ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Uniform } from 'three'

const GRAIN_FRAGMENT = /* glsl */ `
  uniform float seed;
  uniform float amount;
  float grainHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float n = grainHash(gl_FragCoord.xy + seed * vec2(37., 17.)) - .5;
    outputColor = vec4(max(inputColor.rgb + n * amount, 0.), inputColor.a);
  }
`

class GrainEffect extends Effect {
  constructor(amount: number) {
    super('GrainEffect', GRAIN_FRAGMENT, {
      uniforms: new Map([
        ['seed', new Uniform(0)],
        ['amount', new Uniform(amount)],
      ]),
    })
  }
}

/** Fine film grain. `still` holds one grain pattern so screenshots are repeatable. */
function Grain({ amount, still }: { amount: number; still: boolean }) {
  const effect = useMemo(() => new GrainEffect(amount), [amount])
  useEffect(() => () => effect.dispose(), [effect])
  useFrame(({ frameloop }) => {
    // idle, frames come only for the Descent background: the grain holds still behind the sections
    if (still || frameloop === 'demand') return
    const seed = effect.uniforms.get('seed')!
    seed.value = (seed.value + 1) % 64
  })
  return <primitive object={effect} dispose={null} />
}

/**
 * Bloom on the brightest glints only, filmic tone mapping, then grain.
 * Multisampling is only paid for at 1x: on high-density screens the extra pixels
 * already smooth the crack lines and the frame budget has no room for both.
 */
export function Effects({ still }: { still: boolean }) {
  const dpr = useThree(s => s.viewport.dpr)
  return (
    <EffectComposer multisampling={dpr > 1 ? 0 : 4}>
      <Bloom intensity={0.28} luminanceThreshold={0.92} luminanceSmoothing={0.03} mipmapBlur radius={0.4} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Grain amount={0.004} still={still} />
    </EffectComposer>
  )
}
