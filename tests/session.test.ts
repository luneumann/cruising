import { Decoder, Stream } from '@garmin/fitsdk'
import { describe, expect, it } from 'vitest'
import { rideToFit } from '../src/core/fit'
import { BOOST_GRADE_RELIEF } from '../src/core/feel'
import { buildPlan, programById, type ProgramId } from '../src/core/programs'
import { rideStats } from '../src/core/recorder'
import { SimTrainer } from '../src/devices/simTrainer'
import { Session } from '../src/session'

function ride(id: ProgramId) {
  const trainer = new SimTrainer()
  const grades: number[] = []
  const original = trainer.setGrade.bind(trainer)
  trainer.setGrade = (g) => { grades.push(g); original(g) }
  let now = Date.UTC(2026, 11, 15, 18)
  let finished = false
  const session = new Session(buildPlan(programById(id), 'kurz', 'mittel'), trainer,
    { riderKg: 75, bikeKg: 9, ftp: 200 }, () => ({ heartRate: 141 }), { finish: () => { finished = true } }, () => now)
  const run = (seconds: number) => {
    for (let t = 0; t < seconds && !session.done; t += 0.05) { now += 50; session.update(0.05) }
  }
  return { session, trainer, grades, run, isFinished: () => finished }
}

describe('Fahrt', () => {
  it.each(['cruise', 'hills', 'pass', 'chase'] as const)('%s lässt sich bis ins Ziel fahren', (id) => {
    const r = ride(id)
    r.run(3 * 3600)
    expect(r.isFinished()).toBe(true)
    const result = r.session.toRide()
    const stats = rideStats(result.samples)
    expect(stats.distance).toBeCloseTo(r.session.plan.course.length, 0)
    expect(stats.ascent).toBeCloseTo(r.session.plan.course.ascent, -1)
    // ein Messpunkt pro Sekunde, streng aufsteigend
    expect(result.samples.length).toBeGreaterThan(stats.time * 0.97)
    expect(result.samples.every((s, i, a) => !i || s.at > a[i - 1].at)).toBe(true)
    expect(Math.max(...r.grades)).toBeLessThanOrEqual(6)
    const { messages, errors } = new Decoder(Stream.fromByteArray([...rideToFit(result)])).read()
    expect(errors).toEqual([])
    expect(messages.recordMesgs).toHaveLength(result.samples.length)
  })

  it('zeichnet erst ab dem ersten Tritt auf und pausiert beim Stillstand', () => {
    const r = ride('cruise')
    r.trainer.target = 0
    r.run(20)
    expect(r.session.samples).toHaveLength(0)
    r.trainer.target = 180
    r.run(60)
    r.trainer.target = 0
    r.run(300)
    expect(r.session.autoPaused).toBe(true)
    const { time } = r.session
    r.run(60)
    expect(r.session.time).toBe(time)
    r.trainer.target = 180
    r.run(5)
    expect(r.session.autoPaused).toBe(false)
    expect(r.session.toRide().pauses).toHaveLength(1)
  })

  it('friert bei manueller Pause ein und nimmt den Widerstand weg', () => {
    const r = ride('pass')
    r.run(300)
    const before = r.session.distance
    r.session.togglePause()
    r.run(30)
    expect(r.session.distance).toBe(before)
    expect(r.grades.at(-1)).toBe(0)
    r.session.togglePause()
    r.run(5)
    expect(r.session.distance).toBeGreaterThan(before)
  })

  it('macht es im Boost am Trainer leichter', () => {
    const r = ride('pass')
    while (!r.session.game.boostActive) r.run(0.05)
    const { feltGrade } = r.session
    r.session.game.boostLeft = 0
    expect(r.session.feltGrade - feltGrade).toBeCloseTo(BOOST_GRADE_RELIEF)
  })
})
