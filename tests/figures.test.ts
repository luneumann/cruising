import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createFigure } from '../src/world/figures'
import { MOODS } from '../src/world/moods'
import { ellipsoid, sculpt } from '../src/world/sculpt'

describe('Formen', () => {
  it('baut eine geschlossene Kugel mit nach außen zeigenden Flächen', () => {
    const g = sculpt(ellipsoid([0, 0, 0], [0.1, 0.1, 0.1]), [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.01)
    const p = g.getAttribute('position'), idx = g.index!
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    let volume = 0
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(p, idx.getX(i)); b.fromBufferAttribute(p, idx.getX(i + 1)); c.fromBufferAttribute(p, idx.getX(i + 2))
      volume += a.dot(b.cross(c)) / 6
    }
    // Positiv heißt außen; der Wert entspricht dem Kugelvolumen
    expect(volume).toBeCloseTo((4 / 3) * Math.PI * 0.001, 4)
  })
  it('baut den Fahrer schnell und lückenlos', () => {
    const start = performance.now()
    const figure = createFigure(MOODS.night)
    expect(performance.now() - start).toBeLessThan(4000) // grobe Schranke, der Rechner kann nebenbei beschäftigt sein
    let triangles = 0
    for (const g of [figure.torso, figure.head, figure.hands, ...figure.arms.flatMap((a) => [a.upper, a.fore]), ...figure.legs.flatMap((l) => [l.thigh, l.shin, l.shoe])]) g.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      expect(o.geometry.index!.count).toBeGreaterThan(0)
      expect(Math.min(...o.geometry.index!.array)).toBeGreaterThanOrEqual(0)
      triangles += o.geometry.index!.count / 3
    })
    console.log(Math.round(performance.now() - start), 'ms', triangles, 'Dreiecke')
    expect(triangles).toBeLessThan(150_000)
  })
})
