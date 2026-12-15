import { rng } from './random'

/** Abstand der Stützstellen in Metern. */
const STEP = 5

export interface Segment {
  length: number
  /** Steigung in Prozent */
  grade: number
}

export interface CoursePoint {
  x: number
  z: number
  elevation: number
  /** Fahrtrichtung in rad, 0 = nach -z */
  heading: number
}

/**
 * Eine Strecke als Tabelle über die gefahrenen Meter s.
 * Höhe und Steigung kommen aus den Segmenten, die Kurven aus der Saat.
 */
export class Course {
  readonly length: number
  readonly ascent: number
  readonly minElevation: number
  readonly maxElevation: number
  readonly maxGrade: number
  private readonly n: number
  private readonly grades: Float32Array
  private readonly elevations: Float64Array
  private readonly xs: Float64Array
  private readonly zs: Float64Array
  private readonly headings: Float32Array

  constructor(segments: Segment[], seed: number, startElevation = 0, curviness = 1) {
    this.length = segments.reduce((sum, s) => sum + s.length, 0)
    // 1,5 km Auslauf, damit die Welt am Ziel nicht abbricht; 300 m Anlauf liefern negative s.
    this.n = Math.ceil((this.length + 1500) / STEP) + 1
    const raw = new Float32Array(this.n)
    let seg = 0, segEnd = segments[0].length
    for (let i = 0; i < this.n; i++) {
      const s = i * STEP
      while (s >= segEnd && seg < segments.length - 1) segEnd += segments[++seg].length
      raw[i] = s < this.length ? segments[seg].grade : 0
    }
    this.grades = smooth(smooth(raw, 8), 8)

    const random = rng(seed)
    const waves = [900, 410, 230].map((len, i) => ({
      k: (2 * Math.PI) / (len * (0.8 + random() * 0.5)),
      phase: random() * Math.PI * 2,
      amp: [0.34, 0.26, 0.14][i] * curviness,
    }))
    this.elevations = new Float64Array(this.n)
    this.xs = new Float64Array(this.n)
    this.zs = new Float64Array(this.n)
    this.headings = new Float32Array(this.n)
    let ascent = 0, min = startElevation, max = startElevation, maxGrade = 0
    this.elevations[0] = startElevation
    for (let i = 0; i < this.n; i++) {
      const s = i * STEP
      // Die ersten 150 m gerade, damit der Start ruhig wirkt
      const ease = Math.min(1, s / 150)
      let h = 0
      for (const w of waves) h += Math.sin(s * w.k + w.phase) * w.amp
      this.headings[i] = Math.max(-0.9, Math.min(0.9, h * ease))
      if (i === 0) continue
      const rise = ((this.grades[i - 1] + this.grades[i]) / 2 / 100) * STEP
      this.elevations[i] = this.elevations[i - 1] + rise
      const hm = (this.headings[i - 1] + this.headings[i]) / 2
      this.xs[i] = this.xs[i - 1] + Math.sin(hm) * STEP
      this.zs[i] = this.zs[i - 1] - Math.cos(hm) * STEP
      if (s <= this.length) {
        ascent += Math.max(0, rise)
        min = Math.min(min, this.elevations[i])
        max = Math.max(max, this.elevations[i])
        maxGrade = Math.max(maxGrade, this.grades[i])
      }
    }
    this.ascent = ascent
    this.minElevation = min
    this.maxElevation = max
    this.maxGrade = maxGrade
  }

  private sample(table: Float32Array | Float64Array, s: number): number {
    const f = Math.max(0, Math.min(this.n - 1.001, s / STEP))
    const i = Math.floor(f)
    return table[i] + (table[i + 1] - table[i]) * (f - i)
  }

  gradeAt = (s: number) => this.sample(this.grades, s)
  headingAt = (s: number) => this.sample(this.headings, s)

  elevationAt = (s: number) => this.sample(this.elevations, s)
  xAt = (s: number) => this.sample(this.xs, s)
  /** Vor dem Start geht die Straße gerade weiter. */
  zAt = (s: number) => (s < 0 ? -s : this.sample(this.zs, s))

  pointAt(s: number): CoursePoint {
    return { x: this.xAt(s), z: this.zAt(s), elevation: this.elevationAt(s), heading: this.headingAt(s) }
  }

  /** Höhenprofil mit gleichmäßig verteilten Punkten, zum Zeichnen. */
  profile(points: number): number[] {
    return Array.from({ length: points }, (_, i) => this.elevationAt((i / (points - 1)) * this.length))
  }
}

function smooth(src: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(src.length)
  let sum = 0
  const at = (i: number) => src[Math.max(0, Math.min(src.length - 1, i))]
  for (let i = -radius; i <= radius; i++) sum += at(i)
  for (let i = 0; i < src.length; i++) {
    out[i] = sum / (radius * 2 + 1)
    sum += at(i + radius + 1) - at(i - radius)
  }
  return out
}
