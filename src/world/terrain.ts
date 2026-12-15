import * as THREE from 'three'
import type { Course } from '../core/course'
import { fbm, noise2, rng } from '../core/random'
import type { Mood } from './moods'
import { REPEAT } from './brush'
import { painted, unlit } from './style'

export const CHUNK = 100
const ROW = 5
export const ROAD_HALF = 3.4
const AHEAD = 11
const BEHIND = 2

/** Ab hier (Meter zur Straße) reicht grobes Gelände; verhindert lange Splitterflächen. */
const FAR_FROM = 80
const FAR_ROW = 25

/** Querabstände zur Straßenmitte; nach außen gröber. */
const COLUMNS = (() => {
  const right = [5, 8, 12, 18, 26, 36, 50, 68, 92, 124, 165, 220, 300, 420, 600]
  return [...right.map((x) => -x).reverse(), ...right]
})()

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Geländehöhe an Streckenmeter s, seitlich um o Meter versetzt. Negativ = links. */
export function groundHeight(course: Course, mood: Mood, s: number, o: number): number {
  const base = course.elevationAt(s)
  const d = Math.max(0, Math.abs(o) - 7)
  const x = course.xAt(s) + o, z = course.zAt(s)
  const rough = fbm(x * 0.012, z * 0.012)
  const large = fbm(x * 0.0035 + 40, z * 0.0035, 2)
  const away = smoothstep(0, 60, d)
  switch (mood.terrain) {
    case 'coast': {
      if (o < 0) {
        // Klippe mit wechselnder Breite, danach Meer
        const shelf = 3 + (noise2(z * 0.011, 3) + 1) ** 2 * 6
        return base - smoothstep(shelf, shelf + 13, d) * (24 + rough * 4) + away * rough * 2 - 0.12
      }
      return base + away * (7 + rough * 9) + smoothstep(40, 420, d) * (48 + large * 70) - 0.12
    }
    case 'rolling':
      return base + away * rough * 8 + smoothstep(15, 260, d) * (large * 46 + 8) - 0.12
    case 'alpine': {
      const uphill = o > 0 ? 1 : -1
      const slope = uphill > 0 ? d * 0.52 + smoothstep(60, 320, d) * 90 : -d * 0.42
      return base + slope + away * (rough * 18 + large * 40) - 0.12
    }
    case 'plain':
      return base + away * rough * 5 + smoothstep(30, 320, d) * (14 + large * 44) - 0.12
  }
}

export class Terrain {
  readonly group = new THREE.Group()
  private readonly chunks = new Map<number, THREE.Group>()
  private readonly groundMaterial = painted({ vertexColors: true })
  private readonly roadMaterial: THREE.Material
  private readonly lineMaterial: THREE.MeshBasicMaterial
  private readonly treeMaterial = painted({ vertexColors: true })
  private readonly postMaterial = painted({ vertexColors: true })
  private readonly trees: THREE.BufferGeometry[]
  private readonly post = postGeometry()
  private readonly rock: THREE.BufferGeometry
  private readonly colors: Record<'a' | 'b' | 'rock' | 'verge' | 'snow', THREE.Color>
  private readonly foliage: THREE.Color[]

  constructor(private readonly course: Course, private readonly mood: Mood) {
    this.roadMaterial = painted({ color: mood.road.asphalt, flow: true })
    this.lineMaterial = unlit(mood.road.line)
    const c = (hex: string) => new THREE.Color(hex)
    this.colors = {
      a: c(mood.ground.a), b: c(mood.ground.b), rock: c(mood.ground.rock), verge: c(mood.ground.verge), snow: c('#eef3f7'),
    }
    this.foliage = mood.foliage.map(c)
    this.trees = mood.terrain === 'alpine' || mood.terrain === 'plain'
      ? [conifer(1), conifer(0.8)]
      : mood.terrain === 'coast' ? [pine(), bush()] : [broadleaf(), poplar(), bush()]
    this.rock = paint(new THREE.IcosahedronGeometry(1, 0), () => new THREE.Color('#ffffff'))
  }

  /** Baut vor dem Fahrer auf und räumt hinter ihm ab. Beim ersten Mal alles, danach ein Stück pro Bild. */
  update(s: number, everything = false) {
    const here = Math.floor(s / CHUNK)
    const all = everything || this.chunks.size === 0
    for (const [index, chunk] of this.chunks) {
      if (index < here - BEHIND || index > here + AHEAD) {
        this.group.remove(chunk)
        chunk.traverse((o) => {
          if (o instanceof THREE.InstancedMesh) o.dispose()
          else if (o instanceof THREE.Mesh) o.geometry.dispose()
        })
        this.chunks.delete(index)
      }
    }
    for (let i = here - BEHIND; i <= here + AHEAD; i++) {
      if (this.chunks.has(i) || i * CHUNK > this.course.length + 1300) continue
      const chunk = this.build(i)
      this.chunks.set(i, chunk)
      this.group.add(chunk)
      if (!all) return
    }
  }

  private build(index: number): THREE.Group {
    const { course } = this
    const s0 = index * CHUNK
    const origin = course.pointAt(s0)
    const chunk = new THREE.Group()
    // Geometrie relativ zum Stück: bleibt auch nach 60 km genau
    chunk.position.set(origin.x, origin.elevation, origin.z)
    const local = (s: number, o: number, y: number) =>
      new THREE.Vector3(course.xAt(s) + o - origin.x, y - origin.elevation, course.zAt(s) - origin.z)

    const ground = new THREE.Mesh(this.groundGeometry(s0, local), this.groundMaterial)
    ground.receiveShadow = true
    chunk.add(ground)

    const ribbon = (from: number, to: number, lift: number, sFrom = s0, sTo = s0 + CHUNK) => {
      const rows = Math.max(1, Math.round((sTo - sFrom) / ROW))
      const pos: number[] = [], normal: number[] = [], flow: number[] = [], idx: number[] = []
      const along = sFrom % REPEAT
      for (let r = 0; r <= rows; r++) {
        const s = sFrom + ((sTo - sFrom) * r) / rows
        // Quer zur x-Achse statt zur Straße: gleiche Reihen wie das Gelände, darum keine Lücken
        const stretch = 1 / Math.cos(course.headingAt(s))
        const y = course.elevationAt(s) + lift
        for (const o of [from, to]) {
          const p = local(s, o * stretch, y)
          pos.push(p.x, p.y, p.z)
          normal.push(0, 1, 0)
          flow.push(along + s - sFrom, o)
        }
        if (r < rows) { const b = r * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2))
      g.setIndex(idx)
      return g
    }
    const road = new THREE.Mesh(ribbon(-ROAD_HALF, ROAD_HALF, 0), this.roadMaterial)
    road.receiveShadow = true
    chunk.add(road)
    const lines = [ribbon(-ROAD_HALF + 0.22, -ROAD_HALF + 0.34, 0.015), ribbon(ROAD_HALF - 0.34, ROAD_HALF - 0.22, 0.015)]
    for (let s = s0; s < s0 + CHUNK; s += 12.5) lines.push(ribbon(-0.06, 0.06, 0.015, s, s + 5))
    for (const g of lines) chunk.add(new THREE.Mesh(g, this.lineMaterial))

    this.plant(chunk, index, s0, local)
    return chunk
  }

  private groundGeometry(s0: number, local: (s: number, o: number, y: number) => THREE.Vector3) {
    const { course, mood } = this
    const rows = CHUNK / ROW, origin = course.elevationAt(s0)
    const grid: THREE.Vector3[][] = []
    for (let r = 0; r <= rows; r++) {
      const s = s0 + r * ROW
      const key = Math.floor(s / FAR_ROW) * FAR_ROW
      grid.push(COLUMNS.map((o) => {
        if (Math.abs(o) < FAR_FROM) return local(s, o, groundHeight(course, mood, s, o))
        // Zwischen groben Stützstellen interpolieren: gleiche Punkte, aber große, ruhige Flächen
        const a = local(key, o, groundHeight(course, mood, key, o))
        const b = local(key + FAR_ROW, o, groundHeight(course, mood, key + FAR_ROW, o))
        return a.lerp(b, (s - key) / FAR_ROW)
      }))
    }
    // Farbe und Neigung je Punkt statt je Dreieck: keine sichtbaren Facetten. Randreihen kommen aus der Höhenfunktion,
    // damit Nachbarstücke nahtlos anschließen
    const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = []
    const color = new THREE.Color(), normal = new THREE.Vector3(), across = new THREE.Vector3(), forth = new THREE.Vector3()
    const wide = COLUMNS.length
    const point = (r: number, k: number) => {
      if (r >= 0 && r <= rows) return grid[r][k]
      const s = Math.max(0, s0 + r * ROW), o = COLUMNS[k]
      return local(s, o, groundHeight(course, mood, s, o))
    }
    for (let r = 0; r <= rows; r++) for (let k = 0; k < wide; k++) {
      const v = grid[r][k], s = s0 + r * ROW
      across.subVectors(point(r, Math.min(wide - 1, k + 1)), point(r, Math.max(0, k - 1)))
      forth.subVectors(point(r + 1, k), point(r - 1, k))
      normal.crossVectors(across, forth).normalize()
      if (normal.y < 0) normal.negate()
      this.groundColor(color, s, COLUMNS[k], normal.y, v.y + origin)
      pos.push(v.x, v.y, v.z); nor.push(normal.x, normal.y, normal.z); col.push(color.r, color.g, color.b)
      if (r === rows || k === wide - 1) continue
      const a = r * wide + k, b = a + 1, c = a + wide, d = c + 1
      if ((r + k) % 2) idx.push(a, b, c, b, d, c)
      else idx.push(a, b, d, a, d, c)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    g.setIndex(idx)
    return g
  }

  private groundColor(out: THREE.Color, s: number, o: number, flatness: number, height: number) {
    const { colors, mood, course } = this
    if (Math.abs(o) < 8) {
      out.copy(colors.verge)
      if (mood.terrain === 'alpine') out.lerp(colors.snow, smoothstep(0.55, 0.85, this.snowLine(s)) * 0.75)
      return
    }
    // Auch die Farbe in großen Flächen, sonst streift es in der Ferne
    if (Math.abs(o) > FAR_FROM) s = (Math.floor(s / FAR_ROW) + 0.5) * FAR_ROW
    const x = course.xAt(s) + o, z = course.zAt(s)
    // Felder: klar getrennte Flächen statt Verlauf
    const patch = mood.terrain === 'rolling'
      ? (noise2(Math.floor(x / 70) * 3.7, Math.floor(z / 90) * 5.1) > 0 ? 1 : 0)
      : smoothstep(-0.2, 0.3, noise2(x * 0.02, z * 0.02))
    out.copy(colors.a).lerp(colors.b, patch * 0.85)
    out.lerp(colors.rock, smoothstep(0.86, 0.7, flatness))
    if (mood.terrain === 'alpine') {
      const progress = this.snowLine(s)
      out.lerp(colors.rock, smoothstep(0.35, 0.65, progress) * 0.7)
      const snow = smoothstep(0.5, 0.95, progress + (height - course.elevationAt(s)) / 500 + noise2(x * 0.03, z * 0.03) * 0.14)
      out.lerp(colors.snow, snow * smoothstep(0.5, 0.78, flatness))
    }
    const shade = 1 + noise2(x * 0.23, z * 0.23) * 0.07
    out.multiplyScalar(shade)
  }

  /** Fortschritt am Berg: 0 = Wald, 1 = Gipfel im Schnee. */
  private snowLine(s: number) {
    const { minElevation: lo, maxElevation: hi } = this.course
    return (this.course.elevationAt(s) - lo) / Math.max(1, hi - lo)
  }

  private plant(chunk: THREE.Group, index: number, s0: number, local: (s: number, o: number, y: number) => THREE.Vector3) {
    const { course, mood } = this
    const random = rng(index * 7919 + 13)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), scale = new THREE.Vector3()
    const instances = (geometry: THREE.BufferGeometry, material: THREE.Material, items: { m: THREE.Matrix4; c?: THREE.Color }[], shadow: boolean) => {
      if (!items.length) return
      const mesh = new THREE.InstancedMesh(geometry, material, items.length)
      items.forEach((item, i) => { mesh.setMatrixAt(i, item.m); if (item.c) mesh.setColorAt(i, item.c) })
      mesh.castShadow = shadow
      chunk.add(mesh)
    }

    const kinds = this.trees.map(() => [] as { m: THREE.Matrix4; c: THREE.Color }[])
    const thinning = mood.terrain === 'alpine' ? smoothstep(0.72, 0.4, this.snowLine(s0)) : 1
    const wanted = Math.round(mood.treesPerChunk * thinning)
    // Gruppen statt Gleichverteilung: jede Gruppe hat eine Mitte und eine Baumart
    for (let placed = 0; placed < wanted;) {
      const cs = s0 + random() * CHUNK
      const side = mood.terrain === 'coast' || random() > 0.5 ? 1 : -1
      const co = side * (13 + random() ** 1.7 * 170)
      const kind = Math.floor(random() * this.trees.length)
      const size = 1 + Math.floor(random() * 6)
      for (let k = 0; k < size && placed < wanted; k++, placed++) {
        const s = cs + (random() - 0.5) * 26, o = co + (random() - 0.5) * 26
        if (Math.abs(o) < 10) continue
        const p = local(s, o, groundHeight(course, mood, s, o) - 0.3)
        const size = 0.75 + random() * 0.65
        m.compose(p, q.setFromAxisAngle(up, random() * 6.28), scale.set(size, size * (0.9 + random() * 0.3), size))
        kinds[kind].push({ m: m.clone(), c: this.foliage[Math.floor(random() * this.foliage.length)] })
      }
    }
    kinds.forEach((items, i) => instances(this.trees[i], this.treeMaterial, items, true))

    const rocks: { m: THREE.Matrix4; c: THREE.Color }[] = []
    const rockCount = mood.terrain === 'alpine' ? 14 : mood.terrain === 'coast' ? 7 : 2
    for (let i = 0; i < rockCount; i++) {
      const s = s0 + random() * CHUNK
      const o = (random() > 0.5 ? 1 : -1) * (9 + random() ** 2 * 90)
      const size = 0.3 + random() ** 3 * Math.min(2.6, (Math.abs(o) - 8) / 14)
      const p = local(s, o, groundHeight(course, mood, s, o))
      q.setFromEuler(new THREE.Euler(random() * 3, random() * 3, random() * 3))
      m.compose(p, q, scale.set(size * 1.3, size * 0.8, size))
      rocks.push({ m: m.clone(), c: this.colors.rock })
    }
    instances(this.rock, this.treeMaterial, rocks, true)

    // Leitpfosten alle 50 m auf beiden Seiten
    const posts: { m: THREE.Matrix4 }[] = []
    for (const s of [s0, s0 + 50]) for (const side of [-1, 1]) {
      const o = side * 4.5 / Math.cos(course.headingAt(s))
      m.compose(local(s, o, course.elevationAt(s) - 0.1), q.setFromAxisAngle(up, -course.headingAt(s)), scale.set(1, 1, 1))
      posts.push({ m: m.clone() })
    }
    instances(this.post, this.postMaterial, posts, true)
  }

  dispose() {
    for (const chunk of this.chunks.values()) chunk.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    for (const g of [...this.trees, this.post, this.rock]) g.dispose()
    for (const m of [this.groundMaterial, this.roadMaterial, this.lineMaterial, this.treeMaterial, this.postMaterial]) m.dispose()
  }
}

// --- Bausteine -----------------------------------------------------------

/** Einzelflächen mit fester Farbe; die Instanzfarbe wird darauf multipliziert. */
function paint(source: THREE.BufferGeometry, color: (y: number) => THREE.Color): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  const p = g.getAttribute('position')
  const out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i += 3) {
    const c = color((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3)
    for (let k = 0; k < 3; k++) c.toArray(out, (i + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return g
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color']) {
    const arrays = parts.map((p) => p.getAttribute(name).array as Float32Array)
    const all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0))
    let at = 0
    for (const a of arrays) { all.set(a, at); at += a.length }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3))
  }
  return out
}

const white = new THREE.Color('#ffffff')
const bark = new THREE.Color('#8f7a6a')
const trunk = (h: number, r: number) => paint(new THREE.CylinderGeometry(r * 0.7, r, h, 5).translate(0, h / 2, 0), () => bark)

function conifer(width: number) {
  const parts = [trunk(1.6, 0.22)]
  for (let i = 0; i < 4; i++) {
    const r = (2.1 - i * 0.48) * width, y = 2.1 + i * 1.55
    parts.push(paint(new THREE.ConeGeometry(r, 2.6, 7).rotateY(i).translate(0, y, 0), () => white.clone().multiplyScalar(0.85 + i * 0.08)))
  }
  return merge(parts)
}
/** Laubballen: weich schattiert und leicht verbeult, damit kein Vieleck zu sehen ist */
const blob = (r: number, x: number, y: number, z: number, sy = 1) => {
  const g = new THREE.IcosahedronGeometry(1, 2)
  g.deleteAttribute('uv')
  const p = g.getAttribute('position'), v = new THREE.Vector3(), color = new Float32Array(p.count * 3)
  const lump = (d: THREE.Vector3) => 1 + 0.1 * Math.sin(d.x * 5 + x * 3) * Math.sin(d.y * 4 + r * 7) + 0.07 * Math.sin(d.z * 8 + d.x * 6)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    color.fill(0.82 + 0.1 * (v.y + 1), i * 3, i * 3 + 3)
    v.multiplyScalar(r * lump(v))
    p.setXYZ(i, v.x + x, v.y * sy + y, v.z + z)
  }
  // Kugelnormalen, flach gedrückt wie die Form
  const n = g.getAttribute('normal')
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i)
    v.y /= sy
    v.normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  return g
}
const broadleaf = () => merge([trunk(2.4, 0.28), blob(2, 0, 4.2, 0, 0.95), blob(1.4, 1.3, 3.7, 0.4), blob(1.3, -1.1, 3.9, -0.6)])
const poplar = () => merge([trunk(1.6, 0.22), blob(1.15, 0, 5.4, 0, 3.6)])
const pine = () => merge([trunk(4.6, 0.24), blob(2.3, 0, 5.4, 0, 0.42), blob(1.5, 1.2, 4.7, 0.5, 0.4)])
const bush = () => merge([blob(0.9, 0, 0.6, 0, 0.8), blob(0.65, 0.8, 0.45, 0.2, 0.8)])

function postGeometry() {
  return paint(new THREE.BoxGeometry(0.12, 1.05, 0.12, 1, 7, 1).translate(0, 0.52, 0), (y) =>
    new THREE.Color(y > 0.72 && y < 0.92 ? '#26282b' : '#f4f2ec'))
}
