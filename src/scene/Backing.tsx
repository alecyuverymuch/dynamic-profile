/** The dark, blurred mirror the glass lies on. */
export function Backing() {
  return (
    <mesh position={[0, 0, -3]}>
      <planeGeometry args={[400, 400]} />
      <meshStandardMaterial color="#3a4446" metalness={1} roughness={0.32} />
    </mesh>
  )
}
