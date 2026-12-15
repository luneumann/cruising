import type { ConnectionState, Reading, Trainer } from './trainer'

/** Trainer ohne Hardware: Leistung per Tastatur (A/D), leicht schwankend wie echte Beine. */
export class SimTrainer implements Trainer {
  readonly name = 'Simulator'
  readonly simulated = true
  state: ConnectionState = 'connected'
  onChange: (() => void) | null = null
  target = 180
  private grade = 0

  adjust(delta: number) {
    this.target = Math.max(0, Math.min(600, this.target + delta))
  }

  setGrade(grade: number) { this.grade = grade }

  read(): Reading {
    if (this.target === 0) return { power: 0, cadence: 0 }
    const t = performance.now() / 1000
    const wobble = Math.sin(t * 1.3) * 5 + Math.sin(t * 0.37) * 6
    return {
      power: Math.max(0, Math.round(this.target + wobble)),
      cadence: Math.round(88 - this.grade * 2 + Math.sin(t * 0.5) * 2),
    }
  }

  async disconnect() {
    this.state = 'disconnected'
    this.onChange?.()
  }
}
