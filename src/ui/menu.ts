import { PROGRAMS, type Length, type Level, type Plan } from '../core/programs'
import { hasBluetooth } from '../platform'
import type { Settings } from '../settings'
import { el, num, profilePaths, svg } from './dom'

export interface DeviceStatus { name: string | null; busy: boolean; live?: string }

export interface MenuModel {
  settings: Settings
  plan: Plan
  trainer: DeviceStatus
  heartRate: DeviceStatus
  cadence: DeviceStatus
  error: string | null
}

export interface MenuActions {
  change(patch: Partial<Settings>): void
  device(kind: 'trainer' | 'heartRate' | 'cadence'): void
  start(): void
  demo(): void
  history(): void
  settings(): void
}

const LENGTHS: Length[] = ['kurz', 'mittel', 'lang']
const LEVELS: Level[] = ['locker', 'mittel', 'hart']

export function menu({ settings, plan, trainer, heartRate, cadence, error }: MenuModel, act: MenuActions): HTMLElement {
  const { course, program } = plan
  const shape = profilePaths(course.profile(160), 480, 70)

  const choice = <T extends string>(label: string, options: T[], value: T, hint: (o: T) => string, pick: (o: T) => void) =>
    el('fieldset.choice', null, el('legend', null, label),
      ...options.map((o) => el('button', { type: 'button', ariaPressed: String(o === value), onclick: () => pick(o) }, hint(o))))

  const device = (kind: 'trainer' | 'heartRate' | 'cadence', label: string, d: DeviceStatus) =>
    el('button.device', {
      type: 'button', disabled: d.busy || !hasBluetooth, 'data-on': d.name ? '' : null, onclick: () => act.device(kind),
      title: d.name ? `${d.name} trennen` : `${label} verbinden`,
    }, el('span.dot'), el('span', null, label),
    el('strong', { id: `live-${kind}` }, d.busy ? 'suche …' : d.name ? d.live ?? d.name : 'verbinden'))

  return el('main.menu', null,
    el('header', null,
      el('span.wordmark', null, 'Cruising'),
      el('div.devices', null,
        device('trainer', 'Trainer', trainer), device('heartRate', 'Puls', heartRate), device('cadence', 'Trittfrequenz', cadence))),
    el('section.pick', null,
      el('nav', { ariaLabel: 'Programm' },
        ...PROGRAMS.map((p) => el('button.program', {
          type: 'button', ariaPressed: String(p.id === program.id), onclick: () => act.change({ program: p.id }),
        }, p.name))),
      el('p.summary', null, program.summary),
      el('div.profile', null,
        svg(`<path class="area" d="${shape.area}"/><path class="line" d="${shape.line}" vector-effect="non-scaling-stroke"/>`, 'shape', '0 -4 480 76'),
        el('dl.facts', null,
          el('div', null, el('dt', null, 'Strecke'), el('dd', null, `${num(course.length / 1000)} km`)),
          el('div', null, el('dt', null, 'Höhenmeter'), el('dd', null, `${num(course.ascent)} m`)),
          el('div', null, el('dt', null, 'Steilste Stelle'), el('dd', null, `${num(course.maxGrade, 1)} %`)))),
      el('div.choices', null,
        choice('Länge', LENGTHS, settings.length, (l) => `${program.km[l]} km`, (length) => act.change({ length })),
        choice('Härte', LEVELS, settings.level, (l) => l, (level) => act.change({ level }))),
      error && el('p.error', { role: 'alert' }, error),
      !hasBluetooth && el('p.error', null, 'Dieser Browser kann kein Bluetooth. Nimm Chrome oder die Mac-App.'),
      el('div.go', null,
        trainer.name
          ? el('button.primary', { type: 'button', onclick: act.start }, 'Losfahren')
          : el('button.primary', { type: 'button', disabled: trainer.busy || !hasBluetooth, onclick: () => act.device('trainer') },
            trainer.busy ? 'Suche Trainer …' : 'Trainer verbinden'),
        !trainer.name && el('button.quiet', { type: 'button', onclick: act.demo }, 'Ohne Trainer testen'))),
    el('footer', null,
      el('button.quiet', { type: 'button', onclick: act.history }, 'Meine Fahrten'),
      el('button.quiet', { type: 'button', onclick: act.settings }, 'Einstellungen')))
}
