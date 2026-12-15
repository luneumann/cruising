import * as THREE from 'three'
import { ANKLE, FOREARM, HIP, NECK, SHIN, SHOULDER, THIGH, UPPER_ARM, WRIST } from './body'
import { createFigure, type Figure } from './figures'
import { elbowBend, joint } from './joint'
import type { Mood } from './moods'
import { blend, cone, ellipsoid, sculpt } from './sculpt'
import { painted } from './style'

const CRANK = 0.17
const WHEEL = 0.34
// Seitenansicht: z nach hinten positiv, y nach oben. Fahrtrichtung -z.
const BB = new THREE.Vector3(0, 0.28, 0.05)

/** Rad und Fahrfigur. Die Figur selbst steht in figures.ts; hier bewegen sich Kurbel, Räder und Beine. */
export class Rider {
  readonly group = new THREE.Group()
  private readonly lean = new THREE.Group()
  private readonly wheels: THREE.Object3D[] = []
  private readonly crank = new THREE.Group()
  private readonly front = new THREE.Group()
  private readonly figure: Figure
  private get legs() { return this.figure.legs }
  private angle = 0
  private wheelAngle = 0
  private tilt = 0
  private standing = 0
  private tuck = 0
  private cadence = 0
  private work = 0
  private look = 0
  private headTilt = 0
  /** Schräglage in der Kurve, positiv = nach links. Die Kamera legt sich mit. */
  get roll() { return this.tilt }
  private time = 0

  constructor(mood: Mood) {
    const night = mood.stars > 0
    this.group.add(this.lean)
    this.figure = createFigure(mood)
    this.buildBike(mood, night)
    const { torso, head, hands, arms } = this.figure
    this.lean.add(torso, head, hands)
    for (const a of arms) this.lean.add(a.upper, a.fore)
    for (const l of this.legs) this.lean.add(l.thigh, l.shin, l.shoe)

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b2f').multiplyScalar(night ? 4 : 1.6) }))
    tail.position.set(0, 0.9, 0.236)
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

  private buildBike(mood: Mood, night: boolean) {
    const paint = (color: string) => painted({ color, figure: { rim: mood.rider.rim } })
    const frame = paint(mood.rider.bike), dark = paint('#16161f'), metal = paint('#8d93a0')
    const glow = night ? new THREE.MeshBasicMaterial({ color: new THREE.Color(mood.accent).multiplyScalar(1.8) }) : paint('#4a4c58')
    for (const z of [-0.5, 0.49]) {
      const wheel = new THREE.Group()
      // Hochprofilfelge: Querschnitt um die Achse gedreht
      const rim = new THREE.Mesh(new THREE.LatheGeometry([[0.262, 0], [0.29, 0.012], [0.318, 0.011], [0.318, -0.011], [0.29, -0.012], [0.262, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 48).rotateX(Math.PI / 2), dark)
      wheel.add(new THREE.Mesh(new THREE.TorusGeometry(WHEEL - 0.015, 0.014, 8, 48), dark), rim)
      for (const side of [-0.0125, 0.0125]) {
        const line = new THREE.Mesh(new THREE.TorusGeometry(0.297, 0.0045, 5, 48), glow)
        line.position.z = side
        wheel.add(line)
      }
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.54, 4), metal)
        spoke.rotation.z = (i * Math.PI) / 5
        wheel.add(spoke)
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 12).rotateX(Math.PI / 2), dark)
      wheel.add(hub)
      const turner = new THREE.Group()
      turner.rotation.y = Math.PI / 2
      turner.position.set(0, WHEEL, z)
      turner.add(wheel)
      this.wheels.push(wheel)
      if (z > 0) this.lean.add(turner)
      else {
        // Vorderrad lenkt um seine Aufstandslinie
        this.front.position.set(0, 0, z)
        turner.position.z = 0
        this.front.add(turner)
        this.lean.add(this.front)
      }
    }
    const v = (y: number, z: number, x = 0) => new THREE.Vector3(x, y, z)
    const headTop = v(0.85, -0.39), headLow = v(0.71, -0.43), seat = v(0.82, 0.19)
    // Flache Aero-Rohre: tief in Fahrtrichtung, schmal von hinten
    this.lean.add(
      tube(BB, seat, 0.014, frame, 0.021), tube(BB, headLow, 0.017, frame, 0.028), tube(seat, headTop, 0.013, frame, 0.017),
      tube(headTop, headLow, 0.019, frame, 0.025), tube(seat, v(0.975, 0.228), 0.013, dark, 0.022),
    )
    for (const x of [-1, 1]) {
      this.lean.add(
        tube(v(BB.y, BB.z, x * 0.03), v(WHEEL, 0.49, x * 0.05), 0.0075, frame, 0.011), tube(v(0.7, 0.16, x * 0.015), v(WHEEL, 0.49, x * 0.05), 0.006, frame, 0.009),
        tube(v(0.71, -0.43, x * 0.025), v(WHEEL, -0.5, x * 0.045), 0.009, frame, 0.016),
        tube(v(0.925, -0.46, 0), v(0.93, -0.47, x * 0.2), 0.012, dark, 0.02), tube(v(0.93, -0.47, x * 0.2), v(0.945, -0.585, x * 0.2), 0.016, dark),
        tube(v(0.945, -0.585, x * 0.2), v(0.865, -0.6, x * 0.205), 0.012, dark), tube(v(0.865, -0.6, x * 0.205), v(0.8, -0.5, x * 0.215), 0.012, dark),
      )
    }
    this.lean.add(tube(headTop, v(0.925, -0.46), 0.016, dark))
    this.lean.add(new THREE.Mesh(saddle(), dark))
    this.crank.position.copy(BB)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.007, 6, 32).rotateY(Math.PI / 2), dark)
    ring.position.x = 0.05
    const line = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.003, 5, 32).rotateY(Math.PI / 2), glow)
    line.position.x = 0.056
    this.crank.add(ring, line)
    for (const side of [-1, 1]) this.crank.add(tube(v(0, 0, side * 0.07), v(side * CRANK, 0, side * 0.08), 0.011, dark))
    this.lean.add(this.crank)
  }

  /**
   * @param cadence Umdrehungen pro Minute, nur für die Bewegung
   * @param curve Krümmung der Straße in 1/m, positiv = rechts
   * Mit dt = 0 (Foto) nimmt die Figur ihre Haltung sofort ein.
   */
  update(dt: number, speed: number, cadence: number, curve: number, grade: number, effort: number, boost = 0) {
    this.time += dt
    this.wheelAngle += (speed / WHEEL) * dt
    const ease = (rate: number) => (dt > 0 ? Math.min(1, dt * rate) : 1)
    // Beine laufen weich an und aus statt schlagartig
    this.cadence += (cadence - this.cadence) * ease(4)
    if (cadence > 5 || this.cadence > 25) this.angle += (this.cadence / 60) * Math.PI * 2 * dt
    else {
      // Wer rollt, hält die Kurbel waagerecht
      const rest = Math.PI - (this.angle % Math.PI)
      if (rest < Math.PI - 0.001) this.angle += Math.min(rest, dt * 2.5)
    }
    // Etwas mehr Schräglage als echt, sonst liest man sie von hinten nicht
    const target = Math.max(-0.4, Math.min(0.4, -Math.atan((speed * speed * curve) / 9.81) * 1.7))
    this.tilt += (target - this.tilt) * ease(2.2)
    this.look += (Math.max(-0.4, Math.min(0.4, -curve * 22)) - this.look) * ease(1.8)
    // Wiegetritt: im Boost, über der Schwelle und am Berg in Abschnitten
    const climbing = grade > 4 && Math.sin(this.time * 0.35) > 0.1
    const wants = cadence > 20 && (boost > 0.3 || effort > 1.08 || climbing) ? 1 : 0
    this.standing += (wants - this.standing) * ease(1.8)
    const tucked = speed > 12.5 && grade < -1 && !wants ? 1 : 0
    this.tuck += (tucked - this.tuck) * ease(1.2)
    this.work += (Math.min(1.2, cadence > 5 ? effort : 0) - this.work) * ease(1.5)

    const up = this.standing * this.standing * (3 - 2 * this.standing)
    const push = Math.cos(this.angle) // +1: rechtes Bein drückt, -1: linkes
    // Im Sitzen steht das Rad fast still. Im Wiegetritt kippt es unter dem Körper weg, der selbst ruhig bleibt
    const rock = push * (0.004 + this.work * 0.005 + up * 0.075)
    this.lean.rotation.z = this.tilt + rock

    this.posture(push, up, rock, ease)
    this.front.rotation.y = -this.tilt * 0.1 - rock * 0.4
    this.pose()
  }

  /**
   * Haltung des Oberkörpers. Jedes Gelenk bekommt einen kleinen Teil der Bewegung und etwas Verzug, nichts schwingt im Gleichtakt.
   * Drehung um x: negativ = nach vorn beugen. Die Werte sind Bogenmaß, 0.02 sind gut 1 Grad.
   */
  private posture(push: number, up: number, rock: number, ease: (rate: number) => number) {
    const { spine, head } = this.figure, p = spine.pose, t = this.time
    const sit = 1 - up, work = this.work, tuck = this.tuck, riding = Math.min(1, this.cadence / 60)
    // Langsame Unruhe: Niemand sitzt minutenlang gleich auf dem Rad
    const settle = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.19 + 2) * 0.4
    const shift = Math.sin(t * 0.31 + 1) * 0.6 + Math.sin(t * 0.137) * 0.4
    const breath = Math.sin(t * (1.5 + work * 1.7))
    // Der Brustkorb folgt dem Becken mit Verzug, zweimal je Umdrehung nickt er leicht
    const late = Math.cos(this.angle - 0.7) * riding
    const nod = Math.cos(this.angle * 2 - 0.6) * riding
    push *= riding

    p.shift.set(rock * 0.95 + push * 0.006 * sit * work + shift * 0.003, up * (0.05 - Math.cos(this.angle * 2) * 0.011), up * -0.15 + settle * 0.005 * sit)
    // Das Becken kippt zur drückenden Seite, der Brustkorb hält dagegen: Die Wirbelsäule schlängelt sich
    p.pelvis.set(up * 0.035 - tuck * 0.1 - work * 0.02 + settle * 0.012, push * 0.035 * (0.4 + work), -rock * 0.9 - push * 0.028 * (0.4 + work) * sit)
    p.lumbar.set(-work * 0.03 - tuck * 0.06 + settle * 0.02 + nod * 0.004, -late * 0.025 * (0.4 + work), late * 0.02 * (0.4 + work) + shift * 0.012)
    p.chest.set(-work * 0.02 - tuck * 0.05 + breath * 0.008 + nod * 0.006 * (1 + up), -late * 0.03 * (0.4 + work), late * 0.022 * (0.4 + work) - shift * 0.008)
    // Schultern: Die ziehende Seite sinkt und geht zurück, beim Einatmen heben sich beide
    for (const [i, side] of [-1, 1].entries()) {
      const pull = late * side * (0.3 + work + up * 0.8)
      p.shoulders[i].set(side * (tuck * -0.012), -pull * 0.006 + breath * 0.0025 + tuck * 0.012 + work * 0.004, pull * 0.007 - tuck * 0.01)
    }
    const bent = p.pelvis.x + p.lumbar.x + p.chest.x
    const roll = p.pelvis.z + p.lumbar.z + p.chest.z
    // Hals und Kopf gleichen aus, was der Rumpf tut, aber nicht vollständig
    p.neck.set(-bent * 0.45 - work * 0.05 + Math.sin(t * 0.27) * 0.02, this.look * 0.3, -roll * 0.5)
    spine.apply()

    // Ab und zu ein kurzer Blick nach unten auf den Lenker
    const glance = Math.pow(Math.max(0, Math.sin(t * 0.23 + 4)), 24)
    this.headTilt += (-this.tilt * 0.45 - rock * 0.8 - late * 0.02 * (0.4 + work) - this.headTilt) * ease(9)
    head.position.copy(spine.point('neck', NECK))
    head.rotation.set(-0.03 - work * 0.04 - glance * 0.28 + nod * 0.008 * work + breath * 0.006, this.look + Math.sin(t * 0.37 + 3) * 0.04, this.headTilt, 'YXZ')
  }

  private pose() {
    const { spine } = this.figure
    for (const w of this.wheels) w.rotation.z = -this.wheelAngle
    // Vorwärts treten heißt: das vordere Pedal (-z) geht nach unten
    this.crank.rotation.x = -this.angle - Math.PI / 2
    for (const leg of this.legs) {
      const a = this.angle + (leg.side > 0 ? 0 : Math.PI)
      const pedal = new THREE.Vector3(leg.side * 0.1, BB.y - Math.sin(a) * CRANK, BB.z - Math.cos(a) * CRANK)
      // Ferse oben kurz vor dem höchsten Punkt, fast waagerecht beim Durchdrücken
      const heel = 0.27 - Math.sin(a) * 0.13 - Math.cos(a) * 0.09 + this.standing * 0.08
      leg.shoe.position.copy(pedal)
      leg.shoe.rotation.x = -heel
      const ankle = new THREE.Vector3(...ANKLE).applyAxisAngle(RIGHT, -heel).add(pedal)
      joint(leg.thigh, leg.shin, spine.point('pelvis', HIP, leg.side), ankle, THIGH, SHIN, new THREE.Vector3(leg.side * 0.06, 0, -1))
    }
    for (const arm of this.figure.arms) {
      // Hände bleiben am Griff, der Ellbogen gibt nach; in der Abfahrt zieht er sich an den Körper
      joint(arm.upper, arm.fore, spine.point(arm.side < 0 ? 'shoulderL' : 'shoulderR', SHOULDER, arm.side), new THREE.Vector3(arm.side * WRIST[0], WRIST[1], WRIST[2]),
        UPPER_ARM, FOREARM, elbowBend(arm.side, this.standing * 0.3 - this.tuck * 0.25), -1)
      spine.sleeve(arm.side, arm.upper)
    }
  }
}

const RIGHT = new THREE.Vector3(1, 0, 0)

const saddle = () => sculpt(blend(0.03, cone([0, 0.984, 0.06], [0, 0.984, 0.2], 0.016, 0.022, 1.2), ellipsoid([0, 0.985, 0.272], [0.066, 0.02, 0.05])), [-0.1, 0.94, 0.02], [0.1, 1.02, 0.35], 0.009)

const UP = new THREE.Vector3(0, 1, 0)

/** Richtet ein Teil (oben → unten) zwischen zwei Punkten aus. */
function stretch(part: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  part.position.copy(from).add(to).multiplyScalar(0.5)
  part.quaternion.setFromUnitVectors(UP, from.clone().sub(to).normalize())
}
function tube(a: THREE.Vector3, b: THREE.Vector3, width: number, m: THREE.Material, depth = width) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, a.distanceTo(b), 12).scale(width, 1, depth), m)
  stretch(mesh, a, b)
  return mesh
}
