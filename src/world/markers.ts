import * as THREE from 'three'
import type { Plan } from '../core/programs'
import type { Mood } from './moods'
import { painted } from './style'

const VIEW = 700

/** Dinge an festen Streckenpunkten: Kilometersteine, Boost-Felder, Lichttore, Ziel. */
export class Markers {
  readonly group = new THREE.Group()
  private readonly items: { s: number; object: THREE.Object3D }[] = []
  private readonly gates: { light: THREE.MeshBasicMaterial; base: THREE.Color }[] = []
  private readonly padMaterial: THREE.MeshBasicMaterial

  constructor(private readonly plan: Plan, mood: Mood, ftp: number) {
    const { course } = plan
    const night = mood.stars > 0
    for (let km = 1; km * 1000 < course.length; km++) {
      const s = km * 1000
      const ahead = (course.elevationAt(Math.min(course.length, s + 1000)) - course.elevationAt(s)) / 10
      this.place(s, kmStone(km, ahead), 5.3)
    }

    const accent = new THREE.Color(mood.accent)
    this.padMaterial = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(night ? 2.2 : 1.2) })
    const chevron = chevronGeometry()
    for (const s of plan.pads) {
      for (let i = 0; i < 4; i++) {
        const mesh = new THREE.Mesh(chevron, this.padMaterial)
        this.place(s + i * 2.2, mesh, 1.6, 0.03)
        mesh.rotation.x = -Math.atan(course.gradeAt(s) / -100)
      }
    }

    const arch = new THREE.TorusGeometry(4.6, 0.11, 10, 48, Math.PI)
    for (const gate of plan.gates) {
      // Farbe zeigt die Härte: grün = locker, gelb = zügig, rot-orange = über Schwelle
      const base = new THREE.Color(gate.target < 0.72 ? '#57f2b0' : gate.target < 0.95 ? '#ffd65c' : '#ff7a59')
      const light = new THREE.MeshBasicMaterial({ color: base.clone().multiplyScalar(1.7) })
      const object = new THREE.Group()
      object.add(new THREE.Mesh(arch, light))
      const label = sprite(`${Math.round((gate.target * ftp) / 5) * 5} W`, `#${base.getHexString()}`)
      label.position.y = 6.1
      object.add(label)
      this.gates.push({ light, base })
      this.place(gate.s, object, 0, -0.1)
    }
    this.place(course.length, finish(mood.accent), 0)
    this.update(0, 0)
  }

  private place(s: number, object: THREE.Object3D, lateral: number, lift = 0) {
    const p = this.plan.course.pointAt(s)
    object.position.set(p.x + Math.cos(p.heading) * lateral, p.elevation + lift, p.z + Math.sin(p.heading) * lateral)
    object.rotation.set(0, -p.heading, 0)
    object.rotation.order = 'YXZ'
    this.items.push({ s, object })
    this.group.add(object)
  }

  gateResult(index: number, hit: boolean) {
    const gate = this.gates[index]
    gate?.light.color.copy(hit ? gate.base : new THREE.Color('#5a6283')).multiplyScalar(hit ? 6 : 0.6)
  }

  update(s: number, time: number) {
    for (const item of this.items) item.object.visible = item.s > s - 60 && item.s < s + VIEW
    this.padMaterial.opacity = 0.75 + Math.sin(time * 5) * 0.25
  }
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Nach dem Vorbild französischer Passsteine: Kilometer oben, Steigung des nächsten Kilometers darunter. */
function kmStone(km: number, gradeAhead: number) {
  const texture = canvasTexture(256, 320, (c) => {
    c.fillStyle = '#f6f1e3'; c.fillRect(0, 0, 256, 320)
    c.fillStyle = '#e2b73b'; c.fillRect(0, 0, 256, 92)
    c.textAlign = 'center'
    c.fillStyle = '#23262a'
    c.font = '600 72px "Barlow Condensed"'; c.fillText(`km ${km}`, 128, 70)
    c.font = '600 104px "Barlow Condensed"'
    c.fillText(`${gradeAhead.toFixed(1).replace('.', ',').replace('-0,0', '0,0')}%`, 128, 226)
  })
  const stone = painted({ color: '#f6f1e3' })
  const group = new THREE.Group()
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.28), stone)
  body.position.y = 0.45
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 20, 1, false, 0, Math.PI), painted({ color: '#e2b73b' }))
  cap.rotation.set(Math.PI / 2, 0, 0)
  cap.rotation.order = 'XYZ'
  cap.rotation.z = Math.PI / 2
  cap.position.y = 0.95
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1), painted({ map: texture }))
  face.position.set(0, 0.45, 0.145)
  group.add(body, cap, face)
  body.castShadow = true
  return group
}

function sprite(text: string, color: string) {
  const texture = canvasTexture(384, 160, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = '600 140px "Barlow Condensed"'
    c.fillStyle = color
    c.fillText(text, 192, 88)
  })
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, fog: false }))
  s.scale.set(5.2, 2.16, 1)
  return s
}

function chevronGeometry() {
  const shape = new THREE.Shape()
  shape.moveTo(-1.1, 0); shape.lineTo(0, 1); shape.lineTo(1.1, 0); shape.lineTo(1.1, 0.5); shape.lineTo(0, 1.5); shape.lineTo(-1.1, 0.5)
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
}

function finish(accent: string) {
  const group = new THREE.Group()
  const m = painted({ color: accent })
  for (const x of [-4.6, 4.6]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.4, 0.3), m)
    pole.position.set(x, 2.7, 0)
    group.add(pole)
  }
  const texture = canvasTexture(1024, 128, (c) => {
    c.fillStyle = '#17191c'; c.fillRect(0, 0, 1024, 128)
    c.fillStyle = accent; c.font = '600 104px "Barlow Condensed"'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText('ZIEL', 512, 70)
  })
  const banner = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.18, 0.2), [m, m, m, m, new THREE.MeshBasicMaterial({ map: texture }), m])
  banner.position.y = 5
  group.add(banner)
  return group
}
