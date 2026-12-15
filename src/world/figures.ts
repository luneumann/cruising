import * as THREE from 'three'
import { THIGH, SHIN, UPPER_ARM, FOREARM, NECK, HEAD_SHIFT } from './body'
import type { Mood } from './moods'
import { blend, cone, cut, ellipsoid, grow, mirror, sculpt, within, type P3, type Sdf } from './sculpt'
import { along, inArm, Spine, SPAN, weigh } from './spine'
import { painted } from './style'

type Role = 'skin' | 'jersey' | 'trim' | 'shorts' | 'dark' | 'helmet' | 'hair' | 'lens' | 'white' | 'reflector'
interface Piece { role: Role; geometry: THREE.BufferGeometry }
type Part = 'torso' | 'head' | 'hands' | 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'shoe'

export interface Figure {
  torso: THREE.Group
  spine: Spine
  head: THREE.Group
  hands: THREE.Group
  arms: { side: number; upper: THREE.Group; fore: THREE.Group }[]
  legs: { side: number; thigh: THREE.Group; shin: THREE.Group; shoe: THREE.Group }[]
}

// --- Rumpf -------------------------------------------------------------------

// Runder Rücken: Das Becken steht fast aufrecht, der Brustkorb liegt fast flach
const torso = (puff: number): Sdf => blend(0.06,
  cone([0, 1.06, 0.195], [0, 1.185, 0.112], 0.096 + puff, 0.087 + puff, 1.26),
  cone([0, 1.185, 0.112], [0, 1.302, 0.006], 0.087 + puff, 0.1 + puff, 1.25),
  cone([0, 1.302, 0.006], [0, 1.368, -0.105], 0.1 + puff, 0.093 + puff, 1.25),
  mirror(cone([0.065, 1.213, 0.07], [0.1, 1.34, -0.075], 0.045 + puff, 0.05 + puff)), // breiter Rückenmuskel
  mirror(cone([0.068, 1.378, -0.005], [0.085, 1.4, -0.09], 0.036 + puff, 0.039 + puff)), // Schulterblätter, beim Greifen nach vorn gezogen
  mirror(cone([0.018, 1.452, -0.185], [0.118, 1.402, -0.16], 0.034 + puff, 0.04 + puff)), // Trapez fällt vom Hals zur Schulter ab
)
const pelvis = blend(0.05,
  cone([0, 1.045, 0.19], [0, 1.095, 0.175], 0.096, 0.092, 1.16),
  mirror(ellipsoid([0.06, 1.045, 0.245], [0.077, 0.086, 0.084])), // Gesäß
)
/** Drei Rückentaschen, leicht gefüllt */
const pockets = blend(0.012,
  ellipsoid([0, 1.22, 0.155], [0.036, 0.04, 0.042]), mirror(ellipsoid([0.07, 1.206, 0.15], [0.034, 0.04, 0.042])))
const neck = cone([0, 1.405, -0.15], [0, 1.49, -0.335], 0.058, 0.051)

// --- Kopf --------------------------------------------------------------------

const skull = blend(0.028,
  ellipsoid([0, 1.6, -0.335], [0.074, 0.094, 0.094]), ellipsoid([0, 1.555, -0.372], [0.06, 0.08, 0.066]),
  mirror(cone([0.04, 1.515, -0.345], [0.012, 1.492, -0.408], 0.026, 0.022))) // Kiefer und Kinn
const face = blend(0.012, skull, cone([0, 1.574, -0.434], [0, 1.545, -0.45], 0.009, 0.013), mirror(ellipsoid([0.075, 1.565, -0.335], [0.011, 0.028, 0.018])))
const helmetOuter = blend(0.03, ellipsoid([0, 1.63, -0.33], [0.092, 0.089, 0.126]), ellipsoid([0, 1.622, -0.262], [0.074, 0.066, 0.092]))
/** Unterkante: an der Stirn höher als im Nacken */
const belowHelmet = (_x: number, y: number, z: number) => 1.6 - (z + 0.33) * 0.2 - y
const vents: Sdf = (x, y, z) => {
  const back = (z + 0.46) / 0.3, a = Math.abs(x)
  const slot = (at: number, width: number, from: number, to: number) => Math.max(Math.abs(a - at * (1 - back * 0.22)) - width, from - z, z - to)
  // Vorn und hinten je fünf Öffnungen, dazwischen eine Querstrebe
  return Math.max(Math.min(slot(0, 0.0095, -0.43, -0.335), slot(0, 0.0095, -0.315, -0.1), slot(0.034, 0.0095, -0.44, -0.345), slot(0.036, 0.0095, -0.322, -0.1),
    slot(0.066, 0.008, -0.415, -0.335), slot(0.07, 0.008, -0.31, -0.1)), 1.63 + Math.max(0, z + 0.3) * -0.12 - y)
}
/** Farbstreifen über der Unterkante */
const helmetStripe = within(grow(within(helmetOuter, belowHelmet), 0.0015), (x, y, z) => -belowHelmet(x, y, z) - 0.019)
const glasses = within(grow(skull, 0.011), (x, y, z) => Math.max(Math.abs(y - 1.578) - 0.018 + Math.max(0, z + 0.4) * 0.16, z + 0.335, 0.004 - Math.hypot(x, y - 1.548)))
const strap = mirror(blend(0.004, cone([0.077, 1.605, -0.365], [0.064, 1.535, -0.358], 0.0045), cone([0.077, 1.6, -0.3], [0.064, 1.535, -0.358], 0.0045), cone([0.064, 1.535, -0.358], [0.03, 1.478, -0.375], 0.0045)))

// --- Arme und Beine ------------------------------------------------------------

const A = UPPER_ARM / 2, F = FOREARM / 2, T = THIGH / 2, S = SHIN / 2
const upperArm = (puff: number) => blend(0.03,
  ellipsoid([0, A - 0.012, 0], [0.047 + puff, 0.062 + puff, 0.049 + puff]), cone([0, A * 0.8, 0], [0, -A, 0], 0.043 + puff, 0.034 + puff),
  cone([0, A * 0.2, -0.013], [0, -A * 0.5, -0.008], 0.035 + puff, 0.029 + puff), cone([0, A * 0.35, 0.016], [0, -A * 0.35, 0.01], 0.034 + puff, 0.027 + puff)) // Bizeps, Trizeps
const forearm = blend(0.025, cone([0, F, 0], [0, -F, 0], 0.034, 0.023, 1.1), cone([0.004, F * 0.68, -0.004], [0, -F * 0.1, 0], 0.039, 0.029, 1.12))
const hand = mirror(blend(0.012,
  cone([0.198, 0.998, -0.54], [0.198, 0.987, -0.595], 0.024, 0.027, 1.2),
  cone([0.186, 0.98, -0.615], [0.189, 0.93, -0.612], 0.0115, 0.01), cone([0.203, 0.98, -0.618], [0.204, 0.926, -0.612], 0.0115, 0.01), cone([0.219, 0.98, -0.612], [0.217, 0.932, -0.606], 0.011, 0.01),
  cone([0.18, 0.985, -0.57], [0.172, 0.965, -0.605], 0.0125, 0.01))) // Daumen innen am Griff
const thigh = (puff: number) => blend(0.05,
  cone([0, T, 0], [0, -T, 0], 0.074 + puff, 0.047 + puff), cone([0.004, T * 0.45, -0.03], [0, -T * 0.6, -0.018], 0.058 + puff, 0.04 + puff),
  cone([-0.002, T * 0.6, 0.026], [0, -T * 0.55, 0.014], 0.056 + puff, 0.033 + puff), ellipsoid([0, -T + 0.005, -0.016], [0.037 + puff, 0.045, 0.036 + puff])) // Kniescheibe
const shin = (puff: number) => blend(0.03,
  cone([0, S, -0.004], [0, -S, 0], 0.044 + puff, 0.027 + puff), cone([0.011, S * 0.66, 0.022], [0.006, S * 0.08, 0.02], 0.036 + puff, 0.03 + puff),
  cone([-0.012, S * 0.62, 0.022], [-0.006, S * 0.0, 0.018], 0.034 + puff, 0.028 + puff), cone([0, S * 0.2, 0.016], [0, -S * 0.85, 0.012], 0.03 + puff, 0.02 + puff)) // zwei Wadenköpfe, Achillessehne
const shoe = blend(0.025, cone([0, 0.036, -0.07], [0, 0.046, 0.12], 0.027, 0.032, 1.2), cone([0, 0.05, 0.02], [0, 0.075, 0.1], 0.03, 0.034), cone([0, 0.07, 0.112], [0, 0.102, 0.115], 0.036, 0.034))

/** Alle Teile. Läuft einmal beim Start. */
function build(): Record<Part, Piece[]> {
  const body = (sdf: Sdf, cell = 0.0115) => weigh(sculpt(sdf, [-0.27, 0.9, -0.42], [0.27, 1.6, 0.4], cell))
  const skullBox = (sdf: Sdf, cell = 0.007) => sculpt(sdf, [-0.12, 1.43, -0.49], [0.12, 1.75, -0.13], cell)
  const limb = (sdf: Sdf, half: number, cell = 0.0108) => sculpt(sdf, [-0.13, -half - 0.08, -0.13], [0.13, half + 0.1, 0.13], cell)
  const foot = (sdf: Sdf, cell = 0.0075) => sculpt(sdf, [-0.06, -0.02, -0.13], [0.06, 0.16, 0.18], cell)

  const sleeveEnd = -A * 0.18, shortsEnd = -T * 0.36, sockTop = -S * 0.42
  // Ärmel und Rumpf sind ein Stück, die Schulter hat keine Naht
  const arm = within(upperArm(0.007), (_x, y) => sleeveEnd - y)
  const sleeve: Sdf = (x, y, z) => arm(...inArm(Math.abs(x), y, z))
  const collar = cone([0, 1.415, -0.165], [0, 1.442, -0.225], 0.066, 0.06)
  const jersey = within(blend(0.035, blend(0.018, torso(0.007), pockets, collar), sleeve), (_x, y, z) => (0.02 - along(y, z)) * SPAN)
  // Klassisches Brustband, einmal rundum
  const band: Sdf = (_x, y, z) => (Math.abs(along(y, z) - 0.6) - 0.085) * SPAN
  const pocketSeam: Sdf = (_x, y, z) => Math.max((Math.abs(along(y, z) - 0.36) - 0.013) * SPAN, 1.16 - y)
  return {
    torso: [
      { role: 'jersey', geometry: body(jersey, 0.0105) }, { role: 'trim', geometry: body(within(grow(jersey, 0.0025), band), 0.0085) },
      { role: 'dark', geometry: body(within(grow(jersey, 0.0022), pocketSeam), 0.006) },
      { role: 'reflector', geometry: body(within(grow(jersey, 0.004), (x, y, z) => Math.max((Math.abs(along(y, z) - 0.07) - 0.018) * SPAN, Math.abs(x) - 0.05, 1.08 - y)), 0.006) },
      { role: 'shorts', geometry: body(blend(0.03, pelvis, within(torso(0.002), (_x, y, z) => (along(y, z) - 0.14) * SPAN))) },
      { role: 'skin', geometry: body(neck, 0.009) },
    ],
    head: [
      { role: 'skin', geometry: skullBox(face) }, { role: 'helmet', geometry: skullBox(cut(within(helmetOuter, belowHelmet), vents), 0.0055) },
      { role: 'trim', geometry: skullBox(helmetStripe, 0.0055) },
      { role: 'dark', geometry: skullBox(within(grow(helmetOuter, -0.011), (x, y, z) => belowHelmet(x, y, z) + 0.004)) }, { role: 'lens', geometry: skullBox(glasses, 0.006) },
      { role: 'hair', geometry: skullBox(within(grow(skull, 0.006), (_x, y, z) => Math.max(1.535 - y, -0.315 - z))) }, { role: 'dark', geometry: skullBox(strap, 0.0055) },
    ],
    hands: [{ role: 'dark', geometry: sculpt(hand, [-0.26, 0.9, -0.66], [0.26, 1.04, -0.5], 0.0065) }],
    upperArm: [
      { role: 'skin', geometry: limb(within(upperArm(0), (_x, y) => y - A * 0.5), A) },
      { role: 'trim', geometry: limb(within(upperArm(0.0095), (_x, y) => Math.abs(y - sleeveEnd - 0.011) - 0.012), A, 0.0075) },
    ],
    forearm: [{ role: 'skin', geometry: limb(forearm, F, 0.0085) }],
    thigh: [
      { role: 'skin', geometry: limb(within(thigh(0), (_x, y) => y - T * 0.1), T) }, { role: 'shorts', geometry: limb(within(thigh(0.005), (_x, y) => shortsEnd - y), T) },
      { role: 'trim', geometry: limb(within(thigh(0.0065), (_x, y) => Math.abs(y - shortsEnd - 0.014) - 0.011), T, 0.0075) },
    ],
    shin: [{ role: 'skin', geometry: limb(shin(0), S) }, { role: 'white', geometry: limb(within(shin(0.004), (_x, y) => y - sockTop), S) }],
    shoe: [
      { role: 'dark', geometry: foot(shoe) }, { role: 'white', geometry: foot(within(grow(shoe, 0.003), (_x, y) => y - 0.019)) },
      { role: 'reflector', geometry: foot(within(grow(shoe, 0.003), (x, y, z) => Math.max(Math.abs(x) - 0.007, Math.abs(y - 0.06) - 0.022, 0.12 - z)), 0.005) },
    ],
  }
}

let shapes: Record<Part, Piece[]> | null = null

export function createFigure(mood: Mood): Figure {
  shapes ??= build()
  const night = mood.stars > 0
  // Nachts trägt der Lichtsaum die Form, sonst verschwindet der Fahrer im Dunkel
  const edge = new THREE.Color(mood.rider.rim).multiplyScalar(night ? 2.2 : 1)
  // Auf Schwarz wirkt derselbe Saum am Tag wie ein heller Faden
  const soft = edge.clone().multiplyScalar(night ? 1 : 0.35)
  const paint = (color: string, rim: THREE.ColorRepresentation = edge) => painted({ color, figure: { rim } })
  const materials: Record<Role, THREE.Material> = {
    skin: paint('#cf9673'), jersey: paint(mood.rider.jersey), trim: paint(mood.rider.bike), shorts: paint('#20202c', soft), dark: paint('#191922', soft),
    helmet: paint(night ? '#8d86c8' : '#f1eee6'), hair: paint('#33241d', '#000'), lens: paint('#101018'), white: paint(night ? '#a9a3d8' : '#f1eee6'),
    // Reflexstreifen: nachts leuchten sie, tagsüber sind sie nur hell
    reflector: night ? new THREE.MeshBasicMaterial({ color: new THREE.Color(mood.accent).multiplyScalar(1.7) }) : paint('#cfd2d6'),
  }
  /** `pivot`: Punkt der Ruhelage, um den sich das Teil dreht */
  const group = (part: Part, pivot: P3 = [0, 0, 0]) => {
    const g = new THREE.Group()
    for (const p of shapes![part]) {
      const mesh = new THREE.Mesh(p.geometry, materials[p.role])
      mesh.position.set(-pivot[0], -pivot[1], -pivot[2])
      g.add(mesh)
    }
    return g
  }
  const spine = new Spine(), torso = new THREE.Group()
  torso.add(...spine.bones)
  for (const p of shapes.torso) {
    const mesh = new THREE.SkinnedMesh(p.geometry, materials[p.role])
    mesh.bind(spine.skeleton, new THREE.Matrix4())
    mesh.frustumCulled = false // immer im Bild, und die Grenzen der Ruhelage stimmen in Bewegung nicht
    torso.add(mesh)
  }
  return {
    torso, spine, head: group('head', [0, NECK[1] - HEAD_SHIFT[1], NECK[2] - HEAD_SHIFT[2]]), hands: group('hands'),
    arms: [-1, 1].map((side) => ({ side, upper: group('upperArm'), fore: group('forearm') })),
    legs: [-1, 1].map((side) => ({ side, thigh: group('thigh'), shin: group('shin'), shoe: group('shoe') })),
  }
}
