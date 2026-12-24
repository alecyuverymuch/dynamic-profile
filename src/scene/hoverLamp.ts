import * as THREE from 'three'

/**
 * The cracked tile's lamp, as uniforms of the edge glass (see `patchEdge`): one
 * more point light, but only on the fracture edges, and skipped entirely while `reach`
 * is 0. A real third light would be paid for by every pixel of every material on every
 * frame, hovered or not (measured: about 1.4 ms a frame at 1440x900).
 *
 * <GlassTiles> writes these each frame, over the cracked tile; nothing else does.
 */
export const hoverLamp = {
  /** In view space, like the renderer's own lights. */
  position: { value: new THREE.Vector3() },
  /** Colour times intensity (candela). */
  color: { value: new THREE.Color(0, 0, 0) },
  /** World units beyond which it lights nothing; 0 turns it off. */
  reach: { value: 0 },
}
