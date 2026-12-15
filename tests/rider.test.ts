import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { ANKLE, FOREARM, SHIN, THIGH, UPPER_ARM, WRIST } from '../src/world/body'
import type { Figure } from '../src/world/figures'
import { MOODS } from '../src/world/moods'
import { Rider } from '../src/world/rider'

/** Zugriff auf die beweglichen Teile; Fahrtrichtung ist -z. */
interface Parts { crank: THREE.Group; wheels: THREE.Object3D[]; legs: { side: number; shoe: THREE.Object3D }[] }

describe('Fahrer', () => {
  const rider = new Rider(MOODS.coast)
  const parts = rider as unknown as Parts
  const step = (dt: number) => { rider.update(dt, 8, 60, 0, 0, 0.5); rider.group.updateMatrixWorld(true) }

  it('tritt vorwärts: das vordere Pedal geht nach unten, das hintere nach oben', () => {
    for (let i = 0; i < 40; i++) {
      const before = parts.legs.map((l) => l.shoe.position.clone())
      step(0.025)
      parts.legs.forEach((l, k) => {
        const z = (before[k].z + l.shoe.position.z) / 2 - 0.05 // Kurbelmitte
        if (Math.abs(z) > 0.05) expect(Math.sign(l.shoe.position.y - before[k].y)).toBe(Math.sign(z))
      })
    }
  })
  it('hält die Kurbelarme an den Pedalen', () => {
    for (let i = 0; i < 12; i++) {
      step(0.08)
      for (const l of parts.legs) {
        const arm = parts.crank.localToWorld(new THREE.Vector3(0, l.side * 0.17, 0))
        const shoe = l.shoe.getWorldPosition(new THREE.Vector3())
        expect(Math.abs(shoe.y - arm.y)).toBeLessThan(0.01)
        expect(Math.abs(shoe.z - arm.z)).toBeLessThan(0.01)
      }
    }
  })
  it('rollt vorwärts: der vorderste Punkt des Rads geht nach unten', () => {
    const wheel = parts.wheels[0]
    const center = wheel.getWorldPosition(new THREE.Vector3())
    const front = wheel.worldToLocal(center.clone().add(new THREE.Vector3(0, 0, -0.3)))
    step(0.01)
    expect(wheel.localToWorld(front).y).toBeLessThan(center.y)
  })
  it('legt sich in die Kurve: rechts herum kippt der Kopf nach rechts', () => {
    const tilted = (curve: number) => {
      const r = new Rider(MOODS.coast)
      r.update(0, 10, 0, curve, 0, 0.5)
      r.group.updateMatrixWorld(true)
      return (r as unknown as { lean: THREE.Group }).lean.localToWorld(new THREE.Vector3(0, 1.6, 0)).x
    }
    expect(tilted(1 / 60)).toBeGreaterThan(0.2)
    expect(tilted(-1 / 60)).toBeLessThan(-0.2)
  })
  it('hält Hände, Knie und Füße in jeder Haltung zusammen', () => {
    const r = new Rider(MOODS.coast)
    const { figure } = r as unknown as { figure: Figure }
    const end = (o: THREE.Object3D, y: number) => new THREE.Vector3(0, y, 0).applyQuaternion(o.quaternion).add(o.position)
    let seated = 0
    for (let i = 0; i < 600; i++) {
      // Sitzen, Wiegetritt, schnelle Abfahrt, Rollen
      const [grade, effort, boost, cadence] = i < 150 ? [0, 0.6, 0, 80] : i < 300 ? [0, 1.2, 1, 95] : i < 450 ? [-4, 0.3, 0, 70] : [0, 0, 0, 0]
      r.update(1 / 60, 13, cadence, 0.004, grade, effort, boost)
      for (const a of figure.arms) {
        expect(end(a.upper, -UPPER_ARM / 2).distanceTo(end(a.fore, FOREARM / 2))).toBeLessThan(0.002)
        expect(end(a.fore, -FOREARM / 2).distanceTo(new THREE.Vector3(a.side * WRIST[0], WRIST[1], WRIST[2]))).toBeLessThan(0.004)
      }
      for (const l of figure.legs) {
        expect(end(l.thigh, -THIGH / 2).distanceTo(end(l.shin, SHIN / 2))).toBeLessThan(0.002)
        const ankle = new THREE.Vector3(...ANKLE).applyQuaternion(l.shoe.quaternion).add(l.shoe.position)
        expect(end(l.shin, -SHIN / 2).distanceTo(ankle)).toBeLessThan(0.006)
        // Im Sitzen bleibt das Knie unten leicht gebeugt, wie bei richtiger Sattelhöhe
        if (i < 150) seated = Math.max(seated, end(l.thigh, THIGH / 2).distanceTo(end(l.shin, -SHIN / 2)))
      }
    }
    const knee = (Math.acos((THIGH ** 2 + SHIN ** 2 - seated ** 2) / (2 * THIGH * SHIN)) * 180) / Math.PI
    expect(knee).toBeGreaterThan(138)
    expect(knee).toBeLessThan(158)
  })
  it('hält beim Rollen die Kurbel waagerecht und ruhig', () => {
    const r = new Rider(MOODS.coast)
    const { crank } = r as unknown as Parts
    for (let i = 0; i < 100; i++) r.update(1 / 60, 10, 85, 0, 0, 0.6)
    for (let i = 0; i < 240; i++) r.update(1 / 60, 10, 0, 0, 0, 0)
    const before = crank.rotation.x
    for (let i = 0; i < 60; i++) r.update(1 / 60, 10, 0, 0, 0, 0)
    expect(crank.rotation.x).toBeCloseTo(before, 3)
    expect(Math.abs(Math.cos(crank.rotation.x))).toBeLessThan(0.01)
  })
  it('bewegt den Oberkörper locker, aber ohne Sprünge', () => {
    const r = new Rider(MOODS.coast)
    const { figure } = r as unknown as { figure: Figure }
    // Gegenüber der Straße gemessen: Im Wiegetritt kippt das Rad, nicht der Körper
    const places = () => {
      r.group.updateMatrixWorld(true)
      return [figure.head, ...figure.arms.map((a) => a.upper), ...figure.arms.map((a) => a.fore)].map((o) => o.getWorldPosition(new THREE.Vector3()))
    }
    let before = places(), fastest = 0
    const x: number[] = []
    for (let i = 0; i < 1200; i++) {
      const hard = i > 400 && i < 800
      r.update(1 / 60, 9, 85, 0.002, 0, hard ? 1.2 : 0.7, hard ? 1 : 0)
      const now = places()
      if (i > 5) now.forEach((p, k) => { fastest = Math.max(fastest, p.distanceTo(before[k]) * 60) })
      if (i > 150 && i < 400) x.push(now[3].x)
      before = now
    }
    expect(fastest).toBeLessThan(0.8) // Meter pro Sekunde
    // Auch im Sitzen arbeiten die Ellbogen sichtbar mit
    expect(Math.max(...x) - Math.min(...x)).toBeGreaterThan(0.004)
    console.log('Oberkörper: höchstens', fastest.toFixed(2), 'm/s, Ellbogenspiel', ((Math.max(...x) - Math.min(...x)) * 1000).toFixed(1), 'mm')
  })
})
