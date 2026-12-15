import { gateTolerance, type GateResult } from '../core/game'
import type { Session } from '../session'
import { clock, el, num, profilePaths, svg } from './dom'

const GATE_PREVIEW_M = 260

export interface HudActions {
  pause(): void
  quit(): void
  boost(): void
  photo(): void
}

/** Anzeige während der Fahrt. Baut das DOM einmal und ändert danach nur Texte. */
export class Hud {
  readonly root: HTMLElement
  private readonly fields: Record<string, HTMLElement> = {}
  private readonly marker: HTMLElement
  private readonly done: SVGRectElement
  private readonly gate: HTMLElement
  private readonly zone: HTMLElement
  private readonly needle: HTMLElement
  private readonly charge: HTMLElement
  private readonly boost: HTMLElement
  private readonly pausePanel: HTMLElement
  private readonly notice: HTMLElement
  private readonly connection: HTMLElement
  private noticeTimer = 0

  constructor(private readonly session: Session, act: HudActions) {
    const { course, pads } = session.plan
    const field = (id: string, label: string, unit: string, cls = '') =>
      el('div', { className: `field ${cls}`, id: `f-${id}` }, el('span.label', null, label),
        el('span.value', null, (this.fields[id] = el('b', null, '–')), el('i', null, unit)))

    const shape = profilePaths(course.profile(400), 1000, 60)
    const strip = svg(
      `<defs><clipPath id="ridden"><rect x="0" y="-10" width="0" height="90"/></clipPath></defs>
       <path class="area" d="${shape.area}"/><path class="area ridden" d="${shape.area}" clip-path="url(#ridden)"/>
       <path class="line" d="${shape.line}" vector-effect="non-scaling-stroke"/>`, 'shape', '0 -6 1000 68')
    this.done = strip.querySelector('#ridden rect')!
    this.marker = el('span.marker')

    this.charge = el('span.fill')
    this.boost = el('button.boost', { type: 'button', onclick: act.boost }, el('span.text', null, 'Boost'), el('span.bar', null, this.charge))
    this.boost.hidden = !session.game.hasGates && !pads.length
    this.zone = el('span.zone')
    this.needle = el('span.needle')
    this.gate = el('div.gate', { hidden: true },
      el('span.label', null, 'Nächstes Tor'),
      el('span.target', null, (this.fields.target = el('b', null, '')), el('i', null, 'W'), (this.fields.gateDistance = el('em', null, ''))),
      el('span.meter', null, this.zone, this.needle))
    this.notice = el('div.notice', { role: 'status' })
    this.connection = el('div.connection', { role: 'alert', hidden: true }, 'Trainer verbindet sich neu …')

    this.pausePanel = el('div.pause', { hidden: true },
      el('h2', null, 'Pause'),
      el('button.primary', { type: 'button', onclick: act.pause }, 'Weiterfahren'),
      el('button.quiet', { type: 'button', onclick: act.quit }, 'Fahrt beenden und speichern'),
      el('dl.keys', null,
        ...[['Leertaste', 'Boost zünden'], ['↑ ↓', 'schwerer, leichter'], ['C', 'Kamera wechseln'], ['F', 'Foto merken'], ['Esc', 'Pause']]
          .flatMap(([k, t]) => [el('dt', null, k), el('dd', null, t)])))

    this.root = el('div.hud', null,
      el('div.top', null,
        el('div.times', null, field('time', 'Zeit', ''), field('distance', 'Noch', 'km')),
        this.gate,
        el('div.corner', null,
          session.game.hasGates && field('score', 'Punkte', ''),
          el('button.quiet', { type: 'button', onclick: act.photo }, 'Foto'),
          el('button.quiet', { type: 'button', onclick: act.pause }, 'Pause'))),
      this.notice, this.connection,
      el('div.bottom', null,
        el('div.numbers', null,
          field('power', 'Leistung', 'W', 'big'),
          field('speed', 'Tempo', 'km/h'), field('heartRate', 'Puls', 'bpm'), field('cadence', 'Trittfrequenz', 'rpm'),
          el('span.gap'), this.boost, field('grade', 'Steigung', '%', 'grade')),
        el('div.strip', null, strip, ...pads.map((s) => el('span.pad', { style: `left:${(s / course.length) * 100}%` })), this.marker)),
      this.pausePanel)
  }

  private set(id: string, text: string) {
    const node = this.fields[id]
    if (node && node.textContent !== text) node.textContent = text
  }

  update(connected: boolean) {
    const s = this.session, { course } = s.plan
    this.set('power', num(s.power3s))
    this.set('speed', num(s.speed * 3.6, 1))
    this.set('time', clock(s.time))
    this.set('distance', num((course.length - s.distance) / 1000, 1))
    this.set('grade', num(s.grade, 1).replace('-0,0', '0,0'))
    this.set('score', num(s.game.score))
    for (const key of ['heartRate', 'cadence'] as const) {
      const value = s[key]
      this.fields[key].parentElement!.parentElement!.hidden = value === undefined
      if (value !== undefined) this.set(key, num(value))
    }
    const label = this.root.querySelector<HTMLElement>('#f-grade .label')!
    label.textContent = s.offset ? `Steigung, ${s.offset > 0 ? '+' : '−'}${num(Math.abs(s.offset), 1)} am Pedal` : 'Steigung'

    const progress = s.distance / course.length
    this.marker.style.left = `${progress * 100}%`
    this.done.setAttribute('width', String(progress * 1000))

    const { game } = s
    this.boost.dataset.state = game.boostActive ? 'active' : game.boostReady ? 'ready' : 'idle'
    this.boost.firstElementChild!.textContent = game.boostActive ? `Boost ${Math.ceil(game.boostLeft)}` : game.boostReady ? 'Boost bereit' : 'Boost'
    this.charge.style.transform = `scaleX(${game.boostActive ? game.boostLeft / 12 : game.charge})`

    const next = game.upcomingGate()
    const away = next ? next.gate.s - s.distance : Infinity
    this.gate.hidden = away > GATE_PREVIEW_M
    if (next && !this.gate.hidden) {
      const span = next.targetWatts * 0.6, lo = next.targetWatts - span, tolerance = gateTolerance(next.targetWatts)
      const percent = (w: number) => Math.max(0, Math.min(100, ((w - lo) / (2 * span)) * 100))
      this.set('target', num(next.targetWatts))
      this.set('gateDistance', `in ${num(Math.ceil(away / 10) * 10)} m`)
      this.zone.style.left = `${percent(next.targetWatts - tolerance)}%`
      this.zone.style.right = `${100 - percent(next.targetWatts + tolerance)}%`
      this.needle.style.left = `${percent(s.power3s)}%`
      this.gate.dataset.hit = String(Math.abs(s.power3s - next.targetWatts) <= tolerance)
    }
    this.pausePanel.hidden = !s.paused
    this.connection.hidden = connected
    if (!s.started) this.say('Tritt los, die Aufzeichnung startet von selbst', 400)
    else if (s.autoPaused) this.say('Angehalten. Tritt weiter, wenn du bereit bist', 400)
  }

  gateResult(r: GateResult) {
    const { game } = this.session
    this.say(r.hit
      ? `+${r.points}${game.streak > 1 ? `, Serie ${game.streak}` : ''}`
      : `${r.watts} statt ${r.targetWatts} W`, 2200, r.hit ? 'hit' : 'miss')
  }

  say(text: string, ms = 2500, kind = '') {
    this.notice.textContent = text
    this.notice.dataset.kind = kind
    this.notice.dataset.show = ''
    clearTimeout(this.noticeTimer)
    this.noticeTimer = window.setTimeout(() => delete this.notice.dataset.show, ms)
  }
}
