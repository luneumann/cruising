import type { Gate } from './programs'

export const BOOST_SECONDS = 12
/** Zusatzleistung im Boost: man wird spürbar schneller, obwohl es leichter tritt. */
export const BOOST_WATTS = 140
const AUTO_FIRE_AFTER = 6
const CHARGE_PER_HIT = 0.34

export interface GateResult {
  gate: Gate
  targetWatts: number
  watts: number
  hit: boolean
  points: number
}

/** Zielbereich eines Tors: ±12 %, mindestens ±15 W, wegen Messverzug und Genauigkeit des D100. */
export function gateTolerance(targetWatts: number): number {
  return Math.max(15, targetWatts * 0.12)
}

/** Regeln für Boost und Tore. Kennt weder Darstellung noch Trainer. */
export class GameState {
  score = 0
  streak = 0
  bestStreak = 0
  hits = 0
  passed = 0
  charge = 0
  /** Restzeit des laufenden Boosts in Sekunden */
  boostLeft = 0
  private readyFor = 0
  private nextGate = 0
  private nextPad = 0

  constructor(
    private readonly gates: Gate[],
    private readonly pads: number[],
    private readonly ftp: number,
  ) {}

  get boostActive() { return this.boostLeft > 0 }
  get boostReady() { return this.charge >= 1 && !this.boostActive }
  get multiplier() { return Math.min(5, 1 + Math.floor(this.streak / 2)) }
  get hasGates() { return this.gates.length > 0 }

  upcomingGate(): { gate: Gate; index: number; targetWatts: number } | null {
    const gate = this.gates[this.nextGate]
    return gate ? { gate, index: this.nextGate, targetWatts: this.watts(gate) } : null
  }

  private watts(gate: Gate) { return Math.round((gate.target * this.ftp) / 5) * 5 }

  fireBoost(): boolean {
    if (!this.boostReady) return false
    this.charge = 0
    this.startBoost()
    return true
  }

  private startBoost() {
    this.boostLeft = BOOST_SECONDS
    this.readyFor = 0
  }

  /** `power3s` ist das 3-Sekunden-Mittel. Liefert Ereignisse für Anzeige und Ton. */
  update(distance: number, power3s: number, dt: number): { gates: GateResult[]; boostStarted: boolean } {
    const results: GateResult[] = []
    let boostStarted = false
    this.boostLeft = Math.max(0, this.boostLeft - dt)

    while (this.nextPad < this.pads.length && distance >= this.pads[this.nextPad]) {
      this.nextPad++
      this.startBoost()
      boostStarted = true
    }
    while (this.nextGate < this.gates.length && distance >= this.gates[this.nextGate].s) {
      const gate = this.gates[this.nextGate++]
      const targetWatts = this.watts(gate)
      const hit = Math.abs(power3s - targetWatts) <= gateTolerance(targetWatts)
      this.passed++
      let points = 0
      if (hit) {
        this.hits++
        this.streak++
        this.bestStreak = Math.max(this.bestStreak, this.streak)
        points = 100 * this.multiplier
        this.score += points
        this.charge = Math.min(1, this.charge + CHARGE_PER_HIT)
      } else {
        this.streak = 0
      }
      results.push({ gate, targetWatts, watts: Math.round(power3s), hit, points })
    }
    // Niemand muss beim Fahren zur Tastatur greifen: voller Boost zündet von selbst.
    if (this.boostReady) {
      this.readyFor += dt
      if (this.readyFor >= AUTO_FIRE_AFTER) boostStarted = this.fireBoost()
    }
    return { gates: results, boostStarted }
  }
}
