// Create ResultantVector.jsx
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export default function ResultantVector({ direction, magnitude, frequency }) {
  const arrowRef = useRef()

  useFrame(({ clock }) => {
    if (!arrowRef.current || !direction) return

    const t = clock.getElapsedTime()
    // A pulsing factor synchronized with the beat (sharp spike, smooth relax)
    const beatPhase = Math.pow(Math.sin(t * Math.PI * frequency), 4)

    // Ensure the direction vector is normalized before setDirection
    const currentDir = direction.clone().normalize()
    arrowRef.current.setDirection(currentDir)
    
    // Scale the arrow's length to make it huge and pulsing (0 to ~10 units)
    arrowRef.current.setLength(magnitude * beatPhase * 10, 0.4, 0.2)
  })

  // A huge, bright red arrowHelper starting at the organoid center
  return (
    <arrowHelper 
      ref={arrowRef} 
      // Starting direction (straight up), color is pure red
      args={[new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 1, 0xFF0000]} 
    />
  )
}