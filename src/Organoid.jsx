import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createNoise3D } from 'simplex-noise'

export default function Organoid({
  scaleFactor = 1.2,
  beatAmplitude = 0.15,
  contractOrientation = new THREE.Vector3(0, 1, 0).normalize(),
  contractPortion = 0.5,
  anchorsEnabled = false,
  anchorDir = null,
  phaseRef // <-- Passed in from App.jsx Master Clock
}) {
  const meshRef = useRef()

  const { geometry, originalPositions } = useMemo(() => {
    const geo = new THREE.SphereGeometry(2, 64, 64)
    const posAttribute = geo.attributes.position
    const origPos = new Float32Array(posAttribute.count * 3)
    const noise3D = createNoise3D()

    const v = new THREE.Vector3()
    for (let i = 0; i < posAttribute.count; i++) {
      v.fromBufferAttribute(posAttribute, i)
      const noise = noise3D(v.x * 1.5, v.y * 1.5, v.z * 1.5) * 0.15
      v.add(v.clone().normalize().multiplyScalar(noise))
      posAttribute.setXYZ(i, v.x, v.y, v.z)
      
      origPos[i * 3] = v.x
      origPos[i * 3 + 1] = v.y
      origPos[i * 3 + 2] = v.z
    }
    geo.computeVertexNormals()
    return { geometry: geo, originalPositions: origPos }
  }, [])

  useFrame(() => {
    if (!meshRef.current || !phaseRef) return

    // Read the master phase directly
    const currentPhase = phaseRef.current;

    const pos = geometry.attributes.position
    const v = new THREE.Vector3()
    const vDir = new THREE.Vector3()

    for (let i = 0; i < pos.count; i++) {
      v.fromArray(originalPositions, i * 3)
      
      const projection = v.dot(contractOrientation)
      const normalizedProj = Math.max(-1, Math.min(1, projection / 2.0)) 
      const gradient = (normalizedProj + 1.0) / 2.0 
      const bottomMultiplier = (1 - contractPortion) * 2.0
      const topMultiplier = contractPortion * 2.0
      const sideMultiplier = bottomMultiplier + gradient * (topMultiplier - bottomMultiplier)

      // --- ANCHOR DAMPING ---
      let damping = 1.0;
      if (anchorsEnabled && anchorDir) {
        vDir.copy(v).normalize();
        const alignment = Math.abs(vDir.dot(anchorDir));
        damping = 1.0 - Math.pow(alignment, 8); 
      }

      const contractionFactor = beatAmplitude * currentPhase * sideMultiplier * damping
      const scaleParallel = 1.0 - contractionFactor
      const scalePerpendicular = 1.0 / Math.sqrt(Math.max(scaleParallel, 0.001))

      const vParallel = contractOrientation.clone().multiplyScalar(projection)
      const vPerpendicular = v.clone().sub(vParallel)

      vParallel.multiplyScalar(scaleParallel)
      vPerpendicular.multiplyScalar(scalePerpendicular)

      v.copy(vParallel).add(vPerpendicular)
      pos.setXYZ(i, v.x, v.y, v.z)
    }

    pos.needsUpdate = true
    geometry.computeVertexNormals() 
    meshRef.current.scale.setScalar(scaleFactor)
  })

  return (
    <mesh ref={meshRef} geometry={geometry}>
      <meshStandardMaterial 
        color="#e0c0c0" 
        roughness={0.2} 
        metalness={0.1} 
        clearcoat={1.0} 
        clearcoatRoughness={0.1}
        transparent={true} 
        opacity={0.4}       
        depthWrite={false}  
      />
    </mesh>
  )
}