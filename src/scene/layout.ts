/** Camera shared by the scene and by anything that maps pixels to world units. */
export const CAMERA = { fov: 35, z: 120 }

/** World units visible at z=0 for a viewport of the given pixel size. */
export function worldSize(viewport: { width: number; height: number }): { width: number; height: number } {
  const height = 2 * Math.tan((CAMERA.fov * Math.PI) / 360) * CAMERA.z
  return { width: height * (viewport.width / viewport.height), height }
}
