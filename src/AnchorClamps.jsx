import { useRef, useEffect } from 'react'
import * as THREE from 'three'

export default function AnchorClamps({ direction, enabled, organoidRadius = 2.0 }) {
  const topGroupRef = useRef()
  const bottomGroupRef = useRef()

  useEffect(() => {
    if (!topGroupRef.current || !bottomGroupRef.current || !direction) return
    
    // Position the clamping groups exactly at the surface of the organoid
    const posTop = direction.clone().multiplyScalar(organoidRadius)
    const posBottom = direction.clone().multiplyScalar(-organoidRadius)

    topGroupRef.current.position.copy(posTop)
    bottomGroupRef.current.position.copy(posBottom)

    // Make the groups point directly at the center
    topGroupRef.current.lookAt(0, 0, 0)
    bottomGroupRef.current.lookAt(0, 0, 0)
    
    // Rotate 90 degrees so the flat face of the cylinder aligns with the surface
    topGroupRef.current.rotateX(Math.PI / 2)
    bottomGroupRef.current.rotateX(Math.PI / 2)
  }, [direction, organoidRadius])

  // Shared material for a clean, metallic look
  const materialProps = {
    color: enabled ? "#FFD700" : "#444444",
    metalness: 0.8,
    roughness: 0.2,
    transparent: !enabled,
    opacity: enabled ? 1.0 : 0.2
  }

  return (
    <group>
      
      {/* --- TOP ANCHOR --- */}
      <group ref={topGroupRef}>
        {/* 1. The Clamping Plate (Wide and thin) */}
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 0.05, 32]} />
          <meshStandardMaterial {...materialProps} />
        </mesh>
        
        {/* 2. The Mounting Rod (Narrow and long, shifted backward away from center) */}
        <mesh position={[0, -0.6, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 1.2, 16]} />
          <meshStandardMaterial {...materialProps} />
        </mesh>
      </group>

      {/* --- BOTTOM ANCHOR --- */}
      <group ref={bottomGroupRef}>
        {/* 1. The Clamping Plate */}
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 0.05, 32]} />
          <meshStandardMaterial {...materialProps} />
        </mesh>
        
        {/* 2. The Mounting Rod */}
        <mesh position={[0, -0.6, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 1.2, 16]} />
          <meshStandardMaterial {...materialProps} />
        </mesh>
      </group>
      
    </group>
  )
}