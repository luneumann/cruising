import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MOODS } from '../src/world/moods'
import { Rider } from '../src/world/rider'

/** Zugriff auf die beweglichen Teile; Fahrtrichtung ist -z. */
interface Parts { crank: THREE.Group; wheels: THREE.Object3D[]; legs: { side: number; shoe: THREE.Mesh }[] }

describe('Fahrer', () => {
  const rider = new Rider(MOODS.coast)
  const parts = rider as unknown as Parts
  const step = (dt: number) => { rider.update(dt, 8, 60, 0, 0.5); rider.group.updateMatrixWorld(true) }

  it('tritt vorwärts: das vordere Pedal geht nach unten, das hintere nach oben', () => {
    for (let i = 0; i < 40; i++) {
      const before = parts.legs.map((l) => l.shoe.position.clone())
      step(0.025)
      parts.legs.forEach((l, k) => {
        const z = (before[k].z + l.shoe.position.z) / 2 - 0.08 // Mitte der Kurbel samt Schuhversatz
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
        expect(Math.abs(shoe.y - 0.045 - arm.y)).toBeLessThan(0.01)
        expect(Math.abs(shoe.z - 0.03 - arm.z)).toBeLessThan(0.01)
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
})
