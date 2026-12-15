import * as THREE from 'three'

/** Richtung, in die der Ellbogen zeigt: nach unten, hinten und leicht nach außen */
export const elbowBend = (side: number, flare = 0) => new THREE.Vector3(side * (0.42 + flare), -0.8, 0.6)

/**
 * Zwei Glieder zwischen zwei festen Punkten (Kosinussatz). `bend`: Richtung, in die Knie oder Ellbogen zeigt.
 * `front` 1: das Gelenk zeigt nach vorn (Knie), -1: nach hinten (Ellbogen).
 */
export function joint(upper: THREE.Object3D, lower: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, a: number, b: number, bend: THREE.Vector3, front = 1) {
  const dir = to.clone().sub(from)
  const d = Math.min(dir.length(), a + b - 0.002)
  dir.normalize()
  const along = (a * a - b * b + d * d) / (2 * d)
  const out = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize()
  const middle = from.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)))
  const end = from.clone().addScaledVector(dir, d)
  const back = out.multiplyScalar(-front)
  align(upper, from, middle, back)
  align(lower, middle, end, back)
}

/** Glied von oben nach unten ausrichten, Rückseite (+z) möglichst nach `back` */
function align(part: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, back: THREE.Vector3) {
  const y = from.clone().sub(to).normalize(), x = y.clone().cross(back).normalize()
  part.position.copy(from).add(to).multiplyScalar(0.5)
  part.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
  part.updateMatrix()
}
