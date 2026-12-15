import * as THREE from 'three'
import { FOREARM, HIP, SHOULDER, UPPER_ARM, WRIST } from './body'
import { elbowBend, joint } from './joint'
import type { P3 } from './sculpt'

/**
 * Biegsamer Rumpf: Das Netz ist in Ruhelage geformt, jeder Punkt folgt weich gewichtet mehreren Gelenken.
 * So rundet sich der Rücken und das Trikot zieht sich über die Schulter, statt dass starre Teile gegeneinander kippen.
 */
export const BONES = ['pelvis', 'lumbar', 'chest', 'neck', 'shoulderL', 'shoulderR', 'armL', 'armR'] as const
export type BoneName = (typeof BONES)[number]

/** Drehpunkte in Ruhelage */
export const LUMBAR: P3 = [0, 1.15, 0.15]
export const CHEST: P3 = [0, 1.285, 0.06]
export const NECK_BASE: P3 = [0, 1.412, -0.16]

/** Lage entlang der Wirbelsäule: 0 = Becken, 1 = Brustbein. `SPAN` macht daraus Meter. */
export const along = (y: number, z: number) => ((y - 1.06) * 0.312 + (0.19 - z) * 0.29) / 0.1815
export const SPAN = 0.426

/** Rechter Oberarm in Ruhelage (Mitte und Drehung), aus demselben Rechenweg wie in Bewegung */
export const REST_ARM = (() => {
  const upper = new THREE.Object3D(), fore = new THREE.Object3D()
  joint(upper, fore, new THREE.Vector3(...SHOULDER), new THREE.Vector3(...WRIST), UPPER_ARM, FOREARM, elbowBend(1), -1)
  return upper.matrix.clone()
})()
const TO_ARM = REST_ARM.clone().invert()
const restArm = { L: new THREE.Matrix4(), R: TO_ARM }
{
  const upper = new THREE.Object3D(), fore = new THREE.Object3D()
  joint(upper, fore, new THREE.Vector3(-SHOULDER[0], SHOULDER[1], SHOULDER[2]), new THREE.Vector3(-WRIST[0], WRIST[1], WRIST[2]), UPPER_ARM, FOREARM, elbowBend(-1), -1)
  restArm.L = upper.matrix.clone().invert()
}

/** Punkt (rechte Körperhälfte) in Koordinaten des Oberarms */
export function inArm(x: number, y: number, z: number): P3 {
  const e = TO_ARM.elements
  return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]
}

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Schreibt die Gewichte in das Netz. Höchstens vier Gelenke je Punkt. */
export function weigh(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position')
  const index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), side = Math.abs(x), s = along(y, z)
    const [ax, ay, az] = inArm(side, y, z)
    const arm = smooth(-0.015, 0.085, UPPER_ARM / 2 - ay) * (1 - smooth(0.06, 0.105, Math.hypot(ax, az)))
    const shoulder = smooth(0.045, 0.13, side) * smooth(0.7, 0.98, s)
    const neck = smooth(0.0, 0.11, ((y - NECK_BASE[1]) * 0.37 + (NECK_BASE[2] - z) * 0.93)) * (1 - smooth(0.05, 0.09, side))
    const toLumbar = smooth(0.06, 0.42, s), toChest = smooth(0.4, 0.8, s)
    const left = x < 0
    const w = new Array<number>(8).fill(0)
    const body = 1 - arm, trunk = body * (1 - shoulder) * (1 - neck)
    w[0] = trunk * (1 - toLumbar)
    w[1] = trunk * toLumbar * (1 - toChest)
    w[2] = trunk * toLumbar * toChest
    w[3] = body * (1 - shoulder) * neck
    w[left ? 4 : 5] = body * shoulder
    w[left ? 6 : 7] = arm
    const top = w.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 4)
    const sum = top.reduce((a, [v]) => a + v, 0)
    top.forEach(([v, k], n) => { index[i * 4 + n] = k; weight[i * 4 + n] = v / sum })
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4))
  return g
}

export interface SpinePose {
  /** Becken: Verschiebung und Drehung um die Hüftgelenke */
  shift: THREE.Vector3
  pelvis: THREE.Euler
  /** Drehungen jeweils gegenüber dem Gelenk darunter. x negativ = nach vorn beugen */
  lumbar: THREE.Euler
  chest: THREE.Euler
  neck: THREE.Euler
  /** Schultern gegenüber dem Brustkorb, links und rechts */
  shoulders: [THREE.Vector3, THREE.Vector3]
}

export class Spine {
  /** Gelenke als Abweichung von der Ruhelage */
  readonly bones = BONES.map((name) => { const b = new THREE.Bone(); b.name = name; b.matrixAutoUpdate = false; return b })
  readonly skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()))
  readonly pose: SpinePose = {
    shift: new THREE.Vector3(), pelvis: new THREE.Euler(), lumbar: new THREE.Euler(), chest: new THREE.Euler(), neck: new THREE.Euler(),
    shoulders: [new THREE.Vector3(), new THREE.Vector3()],
  }

  private get(name: BoneName) { return this.bones[BONES.indexOf(name)].matrix }

  /** Nach jeder Änderung an `pose` aufrufen, danach `point` */
  apply() {
    const { shift, pelvis, lumbar, chest, neck, shoulders } = this.pose
    this.get('pelvis').makeTranslation(shift).multiply(turn([0, HIP[1], HIP[2]], pelvis))
    this.get('lumbar').copy(this.get('pelvis')).multiply(turn(LUMBAR, lumbar))
    this.get('chest').copy(this.get('lumbar')).multiply(turn(CHEST, chest))
    this.get('neck').copy(this.get('chest')).multiply(turn(NECK_BASE, neck))
    this.get('shoulderL').copy(this.get('chest')).multiply(new THREE.Matrix4().makeTranslation(shoulders[0]))
    this.get('shoulderR').copy(this.get('chest')).multiply(new THREE.Matrix4().makeTranslation(shoulders[1]))
    for (const b of this.bones) b.matrixWorldNeedsUpdate = true
  }

  /** Ärmel an den ausgerichteten Oberarm hängen */
  sleeve(side: number, upper: THREE.Object3D) {
    this.get(side < 0 ? 'armL' : 'armR').copy(upper.matrix).multiply(side < 0 ? restArm.L : restArm.R)
  }

  /** Punkt der Ruhelage, mit einem Gelenk mitbewegt */
  point(bone: BoneName, p: P3, side = 1) {
    return new THREE.Vector3(p[0] * side, p[1], p[2]).applyMatrix4(this.get(bone))
  }
}

const turn = (at: P3, r: THREE.Euler) => new THREE.Matrix4().makeTranslation(...at)
  .multiply(new THREE.Matrix4().makeRotationFromEuler(r)).multiply(new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2]))
