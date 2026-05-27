import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export default function Probe({ altitude, azimuth, radius = 2.5, color = "white" }) {
  const meshRef = useRef()

  // Convert Altitude (-90 to 90) and Azimuth (0 to 360) to 3D Cartesian coordinates
  const position = useMemo(() => {
    // Three.js spherical coordinates use Phi (polar angle from Y axis) and Theta (equator angle)
    const phi = THREE.MathUtils.degToRad(90 - altitude)
    const theta = THREE.MathUtils.degToRad(azimuth)
    
    const x = radius * Math.sin(phi) * Math.sin(theta)
    const y = radius * Math.cos(phi)
    const z = radius * Math.sin(phi) * Math.cos(theta)
    
    return new THREE.Vector3(x, y, z)
  }, [altitude, azimuth, radius])

  // Ensure the probe always points exactly at the center (0,0,0)
  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.lookAt(0, 0, 0)
      // Rotate 90 degrees on X so the cylinder aligns with the lookAt vector
      meshRef.current.rotateX(Math.PI / 2)
    }
  })

  return (
    <mesh position={position} ref={meshRef}>
      {/* A thin cylinder to represent the sensor probe */}
      <cylinderGeometry args={[0.04, 0.01, 0.6, 8]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
    </mesh>
  )
}