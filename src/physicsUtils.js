import * as THREE from 'three'

const YOUNG_MODULUS = 5.0; // Stiffness in kPa
const RADIUS = 2.0;        // Original organoid radius

export const getProbeDir = (altitude, azimuth) => {
  const phi = THREE.MathUtils.degToRad(90 - altitude)
  const theta = THREE.MathUtils.degToRad(azimuth)
  return new THREE.Vector3(
    Math.sin(phi) * Math.sin(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.cos(theta)
  ).normalize()
}

export const calculateForceAtProbe = (
  currentPhase, probeDir, contractOrientation, contractPortion, 
  beatAmplitude, anchorsEnabled, anchorDir
) => {
  const projection = probeDir.dot(contractOrientation)

  const normalizedProj = Math.max(-1, Math.min(1, projection)) 
  const gradient = (normalizedProj + 1.0) / 2.0 
  const bottomMultiplier = (1 - contractPortion) * 2.0
  const topMultiplier = contractPortion * 2.0
  const sideMultiplier = bottomMultiplier + gradient * (topMultiplier - bottomMultiplier)

  // --- ANCHOR DAMPING ---
  let damping = 1.0;
  if (anchorsEnabled && anchorDir) {
    const alignment = Math.abs(probeDir.dot(anchorDir));
    damping = 1.0 - Math.pow(alignment, 8);
  }

  const contractionFactor = beatAmplitude * currentPhase * sideMultiplier * damping
  const scaleParallel = 1.0 - contractionFactor
  const scalePerpendicular = 1.0 / Math.sqrt(Math.max(scaleParallel, 0.001))

  const vParallel = contractOrientation.clone().multiplyScalar(projection)
  const vPerpendicular = probeDir.clone().sub(vParallel)

  vParallel.multiplyScalar(scaleParallel)
  vPerpendicular.multiplyScalar(scalePerpendicular)

  const vDeformed = vParallel.clone().add(vPerpendicular)
  const displacementVec = vDeformed.clone().sub(probeDir)
  
  // --- STRESS CALCULATION (kPa) ---
  const deltaL = displacementVec.dot(probeDir);
  const strain = deltaL / RADIUS;
  const stress = YOUNG_MODULUS * strain;

  return stress;
}

export const calculateEstimatedForce = (f1, f2, f3, dir1, dir2, dir3, prevOrient) => {
  const weight1 = f1 * Math.abs(f1);
  const weight2 = f2 * Math.abs(f2);
  const weight3 = f3 * Math.abs(f3);

  const axisVec = new THREE.Vector3()
    .addScaledVector(dir1, weight1)
    .addScaledVector(dir2, weight2)
    .addScaledVector(dir3, weight3);

  let newOrientation = prevOrient.clone(); 

  if (axisVec.lengthSq() > 0.00001) {
    const calculatedDir = axisVec.normalize();
    if (calculatedDir.dot(prevOrient) < 0) {
      calculatedDir.negate();
    }
    newOrientation.copy(calculatedDir);
  }

  const rmsForce = Math.sqrt((f1 * f1 + f2 * f2 + f3 * f3) / 3.0);
  const estimatedTotalContraction = -rmsForce * 2.85; 
  const resultantMagnitude = Math.abs(estimatedTotalContraction);

  return { resultantMagnitude, derivedOrientation: newOrientation, estimatedTotalContraction };
}

export const calculateTrueForce = (currentPhase, contractOrientation, contractPortion, beatAmplitude) => {
  return -(beatAmplitude * currentPhase * 2) 
}