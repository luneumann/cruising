import { trainerGrade } from './core/feel'
import { BOOST_WATTS, GameState, type GateResult } from './core/game'
import { stepSpeed, type RiderSetup } from './core/physics'
import type { Plan } from './core/programs'
import type { Pause, Ride, Sample } from './core/recorder'
import type { Trainer } from './devices/trainer'

export interface SessionSetup extends RiderSetup { ftp: number }

export interface SessionEvents {
  gate?(result: GateResult): void
  boost?(): void
  finish?(): void
  checkpoint?(ride: Ride): void
}

const CHECKPOINT_EVERY = 15
/** So lange ohne Tritt und ohne Rollen, dann pausiert die Aufzeichnung von selbst. */
const AUTO_PAUSE_AFTER = 3

/** Eine Fahrt von Start bis Ziel. Wird pro Bild mit update(dt) weitergerechnet. */
export class Session {
  speed = 0
  distance = 0
  time = 0
  power = 0
  cadence: number | undefined
  heartRate: number | undefined
  /** Anpassung des Fahrers am Widerstand in Prozentpunkten */
  offset = 0
  paused = false
  autoPaused = false
  started = false
  done = false
  readonly game: GameState
  readonly samples: Sample[] = []
  readonly photos: number[] = []
  private readonly pauses: Pause[] = []
  private readonly id = crypto.randomUUID()
  private startedAt = 0
  private pausedAt = 0
  private idle = 0
  private sinceSample = 0
  private sinceGrade = 1
  private recent: { age: number; power: number }[] = []

  constructor(
    readonly plan: Plan,
    private readonly trainer: Trainer,
    private readonly setup: SessionSetup,
    private readonly sensors: () => { heartRate?: number; cadence?: number },
    private readonly events: SessionEvents,
    /** Austauschbar, damit Tests und Zeitraffer gültige Zeitstempel bekommen */
    private readonly now: () => number = Date.now,
  ) {
    this.game = new GameState(plan.gates, plan.pads, setup.ftp)
  }

  get grade() { return this.plan.course.gradeAt(this.distance) }
  get feltGrade() { return trainerGrade(this.grade, this.game.boostActive, this.offset) }
  get elevation() { return this.plan.course.elevationAt(this.distance) }
  get halted() { return this.paused || this.autoPaused || !this.started }

  /** Mittlere Leistung der letzten 3 Sekunden */
  get power3s() {
    if (!this.recent.length) return 0
    return this.recent.reduce((sum, r) => sum + r.power, 0) / this.recent.length
  }

  update(dt: number) {
    if (this.done) return
    const reading = this.trainer.read()
    const extra = this.sensors()
    this.power = reading.power
    this.cadence = extra.cadence ?? reading.cadence
    this.heartRate = extra.heartRate ?? reading.heartRate
    this.recent = this.recent.map((r) => ({ ...r, age: r.age + dt })).filter((r) => r.age < 3)
    this.recent.push({ age: 0, power: this.power })

    this.sinceGrade += dt
    if (this.sinceGrade >= 1) {
      this.sinceGrade = 0
      this.trainer.setGrade(this.paused ? 0 : this.feltGrade)
    }
    if (this.paused) return

    if (!this.started) {
      if (this.power <= 0) return
      this.started = true
      this.startedAt = this.now()
      this.record()
    }
    if (this.autoPaused) {
      if (this.power <= 0) return
      this.autoPaused = false
      this.endPause()
    }

    const assist = this.game.boostActive && this.power > 0 ? BOOST_WATTS : 0
    this.speed = stepSpeed(this.speed, this.power, this.grade, this.setup, dt, assist)
    this.distance = Math.min(this.plan.course.length, this.distance + this.speed * dt)
    this.time += dt

    const { gates, boostStarted } = this.game.update(this.distance, this.power3s, dt)
    for (const g of gates) this.events.gate?.(g)
    if (boostStarted) this.events.boost?.()

    this.sinceSample += dt
    if (this.sinceSample >= 1) {
      this.sinceSample %= 1
      this.record()
      if (this.samples.length % CHECKPOINT_EVERY === 0) this.events.checkpoint?.(this.toRide())
    }

    this.idle = this.power <= 0 && this.speed < 0.4 ? this.idle + dt : 0
    if (this.idle >= AUTO_PAUSE_AFTER) {
      this.idle = 0
      this.speed = 0
      this.autoPaused = true
      this.pausedAt = this.now()
    }
    if (this.distance >= this.plan.course.length) {
      this.record()
      this.done = true
      this.events.finish?.()
    }
  }

  fireBoost() {
    if (!this.halted && this.game.fireBoost()) this.events.boost?.()
  }

  togglePause() {
    if (this.done) return
    this.paused = !this.paused
    if (!this.started) return
    if (this.paused) {
      if (!this.autoPaused) this.pausedAt = this.now()
      this.autoPaused = false
    } else this.endPause()
  }

  private endPause() {
    this.pauses.push({ from: this.pausedAt, to: this.now() })
  }

  private record() {
    const at = Math.round(this.now() / 1000) * 1000
    // FIT kennt nur ganze Sekunden: pro Sekunde zählt der neueste Punkt, sonst fehlen im Ziel ein paar Meter
    const last = this.samples.at(-1)
    if (last && at < last.at) return
    if (last && at === last.at) this.samples.pop()
    this.samples.push({
      at, t: this.time, distance: this.distance, speed: this.speed, power: this.power,
      elevation: this.elevation, grade: this.grade, cadence: this.cadence, heartRate: this.heartRate,
    })
  }

  /** Aktueller Stand als speicherbare Fahrt. */
  toRide(): Ride {
    const { plan, game } = this
    return {
      id: this.id, programId: plan.program.id, length: plan.length, level: plan.level,
      startedAt: this.startedAt || this.now(), endedAt: this.samples.at(-1)?.at ?? this.now(),
      finished: this.done, simulated: this.trainer.simulated, ftp: this.setup.ftp,
      samples: [...this.samples], pauses: [...this.pauses], photos: [...this.photos],
      ...(game.hasGates && {
        game: { score: game.score, hits: game.hits, gates: game.passed, bestStreak: game.bestStreak },
      }),
    }
  }
}
