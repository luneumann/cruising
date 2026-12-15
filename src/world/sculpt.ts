import * as THREE from 'three'

/**
 * Formt organische Körper aus Abstandsfunktionen: Teile verschmelzen weich ineinander, statt
 * wie Zylinder zusammengesteckt zu wirken. Läuft einmal beim Laden, danach ist es ein normales Netz.
 */
export type Sdf = (x: number, y: number, z: number) => number
export type P3 = readonly [number, number, number]

/** Kapsel mit zwei Radien. `wide` streckt quer zur Fahrtrichtung. */
export function cone(a: P3, b: P3, ra: number, rb = ra, wide = 1): Sdf {
  const bx = (b[0] - a[0]) / wide, by = b[1] - a[1], bz = b[2] - a[2]
  const len = bx * bx + by * by + bz * bz || 1e-9
  return (x, y, z) => {
    const px = (x - a[0]) / wide, py = y - a[1], pz = z - a[2]
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len))
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t)
  }
}

export function ellipsoid(c: P3, r: P3): Sdf {
  const m = Math.min(...r)
  return (x, y, z) => (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * m
}

/** Weiche Vereinigung; k ist die Breite des Übergangs in Metern. */
export const blend = (k: number, ...parts: Sdf[]): Sdf => (x, y, z) => {
  let d = Infinity
  for (const part of parts) {
    const e = part(x, y, z)
    const h = Math.max(0, k - Math.abs(d - e)) / k
    d = Math.min(d, e) - h * h * k * 0.25
  }
  return d
}
export const cut = (body: Sdf, tool: Sdf): Sdf => (x, y, z) => Math.max(body(x, y, z), -tool(x, y, z))
export const within = (body: Sdf, region: Sdf): Sdf => (x, y, z) => Math.max(body(x, y, z), region(x, y, z))
export const grow = (body: Sdf, by: number): Sdf => (x, y, z) => body(x, y, z) - by
/** Beide Körperhälften aus einer rechten Hälfte */
export const mirror = (part: Sdf): Sdf => (x, y, z) => part(Math.abs(x), y, z)

/** Netz per „Surface Nets“: ein Punkt pro Randzelle, Normalen aus dem Gradienten. */
export function sculpt(sdf: Sdf, min: P3, max: P3, cell: number): THREE.BufferGeometry {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / cell) + 1)
  const [nx, ny, nz] = n
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const field = new Float32Array(nx * ny * nz)
  // Blockweise: weit weg von der Oberfläche genügt ein Wert für den ganzen Block. Spart rund 95 % der Arbeit.
  const B = 6, reach = B * cell * 0.87 * 2
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const center = sdf(min[0] + (i0 + B / 2) * cell, min[1] + (j0 + B / 2) * cell, min[2] + (k0 + B / 2) * cell)
    const far = Math.abs(center) > reach
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) {
      field[at(i, j, k)] = far ? center : sdf(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell)
    }
  }
  const ids = new Int32Array(field.length).fill(-1)
  const pos: number[] = [], nor: number[] = [], idx: number[] = []
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1])
  const offsets = corners.map(([a, b, c]) => at(a, b, c))
  const edges: [number, number][] = []
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit])

  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k), inside = field[o] < 0
    if (offsets.every((d) => field[o + d] < 0 === inside)) continue
    const v = offsets.map((d) => field[o + d])
    let sx = 0, sy = 0, sz = 0, hits = 0
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue
      const t = v[a] / (v[a] - v[b])
      sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t
      sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t
      sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t
      hits++
    }
    if (!hits) continue
    const x = min[0] + (i + sx / hits) * cell, y = min[1] + (j + sy / hits) * cell, z = min[2] + (k + sz / hits) * cell
    ids[at(i, j, k)] = pos.length / 3
    pos.push(x, y, z)
    const e = cell * 0.5
    const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e)
    const g = Math.hypot(gx, gy, gz) || 1
    nor.push(gx / g, gy / g, gz / g)
  }
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0
    for (let axis = 0; axis < 3; axis++) {
      const [dx, dy, dz] = step[axis]
      if (here === field[at(i + dx, j + dy, k + dz)] < 0) continue
      const u = step[(axis + 1) % 3], w = step[(axis + 2) % 3]
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([p, r]) =>
        ids[at(i - u[0] * p - w[0] * r, j - u[1] * p - w[1] * r, k - u[2] * p - w[2] * r)])
      if (here) idx.push(q[0], q[1], q[2], q[0], q[2], q[3])
      else idx.push(q[0], q[2], q[1], q[0], q[3], q[2])
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}
