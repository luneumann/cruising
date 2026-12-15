import * as THREE from 'three'
import type { Mood } from './moods'
import { painted } from './style'

const CRANK = 0.17
const THIGH = 0.43
const SHIN = 0.45
const WHEEL = 0.34
// Seitenansicht: z nach hinten positiv, y nach oben. Fahrtrichtung -z.
const BB = new THREE.Vector3(0, 0.28, 0.05)
const HIP = new THREE.Vector3(0, 0.98, 0.24)
const SHOULDER = new THREE.Vector3(0, 1.36, -0.22)
const HANDS = new THREE.Vector3(0, 0.96, -0.56)
const HEAD = new THREE.Vector3(0, 1.56, -0.38)

/** Fahrer und Rad aus einfachen Formen. Die Beine folgen der Kurbel per Zwei-Knochen-IK. */
export class Rider {
  readonly group = new THREE.Group()
  private readonly lean = new THREE.Group()
  private readonly wheels: THREE.Object3D[] = []
  private readonly crank = new THREE.Group()
  private readonly legs: { side: number; thigh: THREE.Mesh; shin: THREE.Mesh; shoe: THREE.Mesh }[] = []
  private readonly upper = new THREE.Group()
  private angle = 0
  private wheelAngle = 0
  private heading = 0

  constructor(mood: Mood) {
    const night = mood.stars > 0
    const material = (color: string) => painted({ color, figure: { rim: mood.rider.rim } })
    const jersey = material(mood.rider.jersey), skin = material('#c4835f'), bib = material('#20202e')
    const frame = material(mood.accent), dark = material('#16161f'), metal = material('#b9bec4')
    // Leuchtstreifen an Rücken und Felgen, nachts deutlich heller
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(mood.accent).multiplyScalar(night ? 2.4 : 1.15) })
    this.group.add(this.lean)

    // Rad
    for (const z of [-0.5, 0.49]) {
      const wheel = new THREE.Group()
      wheel.position.set(0, WHEEL, z)
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(WHEEL - 0.02, 0.018, 8, 40), dark)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL - 0.055, 0.014, 6, 40), glow)
      wheel.add(tyre, rim)
      for (let i = 0; i < 6; i++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, WHEEL * 1.85, 4), metal)
        spoke.rotation.z = (i * Math.PI) / 6
        wheel.add(spoke)
      }
      const turner = new THREE.Group()
      turner.rotation.y = Math.PI / 2
      turner.add(wheel)
      turner.position.copy(wheel.position)
      wheel.position.set(0, 0, 0)
      this.wheels.push(wheel)
      this.lean.add(turner)
    }
    const v = (y: number, z: number, x = 0) => new THREE.Vector3(x, y, z)
    const rear = v(WHEEL, 0.49), front = v(WHEEL, -0.5), headTop = v(0.86, -0.4), headLow = v(0.72, -0.43), seat = v(0.84, 0.2)
    for (const [a, b, r, m] of [
      [BB, seat, 0.017, frame], [BB, headLow, 0.023, frame], [seat, headTop, 0.016, frame],
      [BB, rear, 0.011, frame], [seat, rear, 0.01, frame], [headTop, headLow, 0.022, frame], [headLow, front, 0.014, frame],
      [seat, v(0.93, 0.225), 0.013, dark], [headTop, v(0.93, -0.47), 0.014, dark],
    ] as const) this.lean.add(tube(a, b, r, m))
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.26), dark)
    saddle.position.set(0, 0.945, 0.2)
    this.lean.add(saddle, tube(v(0.93, -0.47, -0.2), v(0.93, -0.47, 0.2), 0.013, dark))
    for (const x of [-0.2, 0.2]) {
      this.lean.add(tube(v(0.93, -0.47, x), v(0.94, -0.57, x), 0.015, dark), tube(v(0.94, -0.57, x), v(0.8, -0.53, x), 0.013, dark))
    }
    this.crank.position.copy(BB)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 6, 28), dark)
    ring.rotation.y = Math.PI / 2
    ring.position.x = 0.05
    this.crank.add(ring)
    for (const side of [-1, 1]) this.crank.add(tube(v(0, 0, side * 0.07), v(side * CRANK, 0, side * 0.08), 0.012, dark))
    this.lean.add(this.crank)

    // Oberkörper
    const back = v(1.24, 0.06)
    this.upper.add(
      limb(HIP, back, 0.135, 0.14, jersey), limb(back, SHOULDER, 0.14, 0.13, jersey),
      limb(v(SHOULDER.y, SHOULDER.z, -0.14), v(SHOULDER.y, SHOULDER.z, 0.14), 0.085, 0.085, jersey),
      limb(SHOULDER, HEAD, 0.05, 0.05, skin),
    )
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.149, 0.045, 20), glow)
    stripe.position.copy(back)
    stripe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), SHOULDER.clone().sub(HIP).normalize())
    const hips = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), bib)
    hips.position.copy(HIP).add(new THREE.Vector3(0, -0.01, 0.01))
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), skin)
    face.position.copy(HEAD)
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), frame)
    helmet.scale.set(0.92, 0.95, 1.3)
    helmet.position.copy(HEAD).add(new THREE.Vector3(0, 0.015, 0.015))
    helmet.rotation.x = 0.12
    this.upper.add(stripe, hips, face, helmet)
    for (const side of [-1, 1]) {
      const shoulder = v(SHOULDER.y, SHOULDER.z, side * 0.17), hand = v(HANDS.y, HANDS.z, side * 0.2)
      const elbow = shoulder.clone().lerp(hand, 0.5).add(v(-0.05, 0.05, side * 0.04))
      this.upper.add(limb(shoulder, elbow, 0.055, 0.045, jersey), limb(elbow, hand, 0.042, 0.032, skin))
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), dark)
      glove.position.copy(hand)
      this.upper.add(glove)
    }
    this.lean.add(this.upper)

    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.058, THIGH, 12), bib)
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.034, SHIN, 12), skin)
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), bib)
      knee.position.y = -THIGH / 2
      thigh.add(knee)
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.25), jersey)
      this.legs.push({ side, thigh, shin, shoe })
      this.lean.add(thigh, shin, shoe)
    }

    // Rücklicht
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b2f').multiplyScalar(night ? 4 : 1.6) }))
    tail.position.set(0, 0.82, 0.25)
    this.lean.add(tail)
    if (night) {
      const lamp = new THREE.SpotLight('#ffe9c4', 150, 80, 0.4, 1, 1.4)
      lamp.position.set(0, 0.95, -0.6)
      lamp.target.position.set(0, 0, -18)
      this.group.add(lamp, lamp.target)
    }
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true })
    this.pose()
  }

  /** @param cadence Umdrehungen pro Minute, nur für die Bewegung */
  update(dt: number, speed: number, cadence: number, heading: number, effort: number) {
    this.angle += (cadence / 60) * Math.PI * 2 * dt
    this.wheelAngle += (speed / WHEEL) * dt
    const turn = dt > 0 ? (heading - this.heading) / dt : 0
    this.heading = heading
    const target = Math.max(-0.35, Math.min(0.35, -turn * speed / 9.81))
    this.lean.rotation.z += (target - this.lean.rotation.z) * Math.min(1, dt * 4)
    // Je härter getreten wird, desto mehr arbeitet der Oberkörper
    this.upper.rotation.z = Math.sin(this.angle) * 0.012 * (1 + effort * 2)
    this.upper.position.y = Math.abs(Math.cos(this.angle)) * 0.004 * (1 + effort)
    this.pose()
  }

  private pose() {
    for (const w of this.wheels) w.rotation.z = -this.wheelAngle
    // Vorwärts treten heißt: das vordere Pedal (-z) geht nach unten
    this.crank.rotation.x = -this.angle - Math.PI / 2
    for (const leg of this.legs) {
      const a = this.angle + (leg.side > 0 ? 0 : Math.PI)
      const x = leg.side * 0.105
      const pedal = new THREE.Vector3(x, BB.y - Math.sin(a) * CRANK, BB.z - Math.cos(a) * CRANK)
      const ankle = pedal.clone().add(new THREE.Vector3(0, 0.1, 0.09))
      const hip = new THREE.Vector3(x * 0.95, HIP.y, HIP.z)
      const reach = hip.distanceTo(ankle)
      const d = Math.min(reach, THIGH + SHIN - 0.001)
      // Kosinussatz: wie weit liegt das Knie entlang und vor der Linie Hüfte–Knöchel
      const along = (THIGH ** 2 - SHIN ** 2 + d ** 2) / (2 * d)
      const off = Math.sqrt(Math.max(0, THIGH ** 2 - along ** 2))
      const dir = ankle.clone().sub(hip).normalize()
      const forward = new THREE.Vector3(0, -dir.z, dir.y).multiplyScalar(dir.y < 0 ? 1 : -1)
      const knee = hip.clone().addScaledVector(dir, along).addScaledVector(forward, off)
      stretch(leg.thigh, hip, knee)
      stretch(leg.shin, knee, ankle)
      leg.shoe.position.copy(pedal).add(new THREE.Vector3(0, 0.045, 0.03))
      leg.shoe.rotation.x = -0.18 + Math.sin(a) * 0.12
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0)

/** Richtet einen Zylinder (oben → unten) zwischen zwei Punkten aus. */
function stretch(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) {
  mesh.position.copy(from).add(to).multiplyScalar(0.5)
  mesh.quaternion.setFromUnitVectors(UP, from.clone().sub(to).normalize())
}
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), m)
  stretch(mesh, a, b)
  return mesh
}
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, m: THREE.Material) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.CylinderGeometry(ra, rb, a.distanceTo(b), 14), m)
  stretch(body, a, b)
  const start = new THREE.Mesh(new THREE.SphereGeometry(ra, 14, 10), m)
  start.position.copy(a)
  const end = new THREE.Mesh(new THREE.SphereGeometry(rb, 14, 10), m)
  end.position.copy(b)
  g.add(body, start, end)
  return g
}
