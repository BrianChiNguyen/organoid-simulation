import * as THREE from 'three'

const YOUNG_MODULUS = 5.0; // Stiffness in kPa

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
  // 1. Calculate anchor boundary damping
  let damping = 1.0;
  if (anchorsEnabled && anchorDir) {
    const alignment = Math.abs(probeDir.dot(anchorDir));
    damping = 1.0 - Math.pow(alignment, 8);
  }

  // 2. Determine the True Global Force Vector at this exact millisecond
  const forceMag = -(beatAmplitude * currentPhase * 2) * damping;
  const trueForceVec = contractOrientation.clone().multiplyScalar(forceMag);
  
  // 3. Linear Projection Assumption: 
  // The probe measures the exact mathematical dot product of the 3D force vector along its 1D axis.
  const linearProjection = probeDir.dot(trueForceVec);
  
  // 4. Scale to kPa for the UI Graphs
  const stress_kPa = linearProjection * (YOUNG_MODULUS / 2.0);

  return stress_kPa;
}

export const calculateEstimatedForce = (f1, f2, f3, dir1, dir2, dir3, prevOrient) => {
  // 1. Construct the 3x3 Projection Matrix from our Probe Directions
  const P = new THREE.Matrix3();
  P.set(
    dir1.x, dir1.y, dir1.z,
    dir2.x, dir2.y, dir2.z,
    dir3.x, dir3.y, dir3.z
  );

  // Check for coplanar probes (determinant near 0)
  const det = P.determinant();
  if (Math.abs(det) < 0.0001) {
    return { resultantMagnitude: 0, derivedOrientation: prevOrient, estimatedTotalContraction: 0 };
  }

  // 2. Invert the Matrix (P^-1)
  const P_inv = new THREE.Matrix3().copy(P).invert();

  // 3. Apply the inverted matrix to our scalar stress readings
  const readings = new THREE.Vector3(f1, f2, f3);
  const estimatedForceVector = readings.applyMatrix3(P_inv);

  let resultantMagnitude = estimatedForceVector.length();
  let newOrientation = prevOrient.clone(); 

  if (resultantMagnitude > 0.00001) {
    // Because the primary force is a contraction (negative), the raw mathematical vector points inwards.
    // We negate it to extract the outward axis of orientation (perfectly matching the white arrows).
    newOrientation.copy(estimatedForceVector.clone().negate().normalize());
  }

  // 4. Calibrate the magnitude back to the True Force baseline
  const estimatedTotalContraction = -resultantMagnitude / (YOUNG_MODULUS / 2.0); 

  return { resultantMagnitude, derivedOrientation: newOrientation, estimatedTotalContraction };
}

export const calculateTrueForce = (currentPhase, contractOrientation, contractPortion, beatAmplitude) => {
  return -(beatAmplitude * currentPhase * 2) 
}