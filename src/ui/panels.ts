import { programById } from '../core/programs'
import { rideStats, type Ride } from '../core/recorder'
import type { FoundDevice } from '../platform'
import type { Settings } from '../settings'
import { clock, el, num, profilePaths, svg } from './dom'

const date = (ms: number) =>
  new Date(ms).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

// --- Auswertung ------------------------------------------------------------

export interface SummaryActions {
  save(what: 'fit' | 'image'): Promise<string>
  upload(target: 'garmin' | 'strava'): void
  photo(index: number): void
  close(): void
  remove(): void
}

export function summary(ride: Ride, image: HTMLCanvasElement, photoCount: number, photo: number, act: SummaryActions): HTMLElement {
  const stats = rideStats(ride.samples)
  const buckets = 180
  const averaged = (pick: (s: Ride['samples'][number]) => number) => Array.from({ length: buckets }, (_, i) => {
    const from = Math.floor((i / buckets) * ride.samples.length)
    const part = ride.samples.slice(from, Math.max(from + 1, Math.floor(((i + 1) / buckets) * ride.samples.length)))
    return part.reduce((a, s) => a + pick(s), 0) / part.length
  })
  const hills = profilePaths(averaged((s) => s.elevation), 600, 120)
  const watts = averaged((s) => s.power)
  const top = Math.max(100, ...watts)
  const powerLine = watts.map((w, i) => `${i ? 'L' : 'M'}${((i / (buckets - 1)) * 600).toFixed(1)} ${(120 - (w / top) * 112).toFixed(1)}`).join('')

  const fact = (label: string, value: string) => el('div', null, el('dt', null, label), el('dd', null, value))
  const status = el('p.status', { role: 'status' })
  const saveButton = (what: 'fit' | 'image', label: string, cls: 'primary' | 'secondary') =>
    el(`button.${cls}`, {
      type: 'button',
      onclick: async () => {
        try { status.textContent = `Gespeichert: ${await act.save(what)}` }
        catch (e) { status.textContent = `Speichern hat nicht geklappt: ${(e as Error).message}` }
      },
    }, label)

  image.className = 'share'
  return el('main.sheet.summary', null,
    el('div.picture', null, image,
      photoCount > 1 && el('div.thumbs', { role: 'group', ariaLabel: 'Bildausschnitt' },
        ...Array.from({ length: photoCount }, (_, i) =>
          el('button', { type: 'button', ariaPressed: String(i === photo), onclick: () => act.photo(i) }, `Bild ${i + 1}`)))),
    el('div.details', null,
      el('p.when', null, date(ride.startedAt), ride.simulated ? ', mit Simulator' : ''),
      el('h1', null, programById(ride.programId).name),
      el('dl.facts', null,
        fact('Strecke', `${num(stats.distance / 1000, 1)} km`), fact('Zeit', clock(stats.time)),
        fact('Höhenmeter', `${num(stats.ascent)} m`), fact('Tempo', `${num(stats.avgSpeed * 3.6, 1)} km/h`),
        fact('Leistung im Schnitt', `${num(stats.avgPower)} W`), fact('Normalisiert', `${num(stats.normalizedPower)} W`),
        fact('Spitze', `${num(stats.maxPower)} W`), fact('Energie', `${num(stats.kilojoules)} kcal`),
        ...(stats.avgHeartRate ? [fact('Puls im Schnitt', num(stats.avgHeartRate)), fact('Puls maximal', num(stats.maxHeartRate!))] : []),
        ...(ride.game ? [fact('Punkte', num(ride.game.score)), fact('Tore getroffen', `${ride.game.hits} von ${ride.game.gates}`)] : [])),
      el('figure', null,
        svg(`<path class="area" d="${hills.area}"/><path class="line" d="${powerLine}" vector-effect="non-scaling-stroke"/>`, 'shape', '0 -4 600 126'),
        el('figcaption', null, `Linie: Leistung bis ${num(top)} W. Fläche: Höhe.`)),
      el('div.go', null, saveButton('fit', 'FIT-Datei sichern', 'primary'), saveButton('image', 'Bild sichern', 'secondary')),
      status,
      el('p.hint', null, 'Die FIT-Datei dann hochladen bei ',
        el('button.link', { type: 'button', onclick: () => act.upload('garmin') }, 'Garmin Connect'), ' und ',
        el('button.link', { type: 'button', onclick: () => act.upload('strava') }, 'Strava'), '.'),
      el('div.end', null,
        el('button.quiet', { type: 'button', onclick: act.close }, 'Zurück zum Menü'),
        el('button.quiet', { type: 'button', onclick: act.remove }, 'Fahrt löschen'))))
}

// --- Frühere Fahrten ---------------------------------------------------------

export function history(rides: Ride[], open: (r: Ride) => void, close: () => void): HTMLElement {
  return el('main.sheet.history', null,
    el('header', null, el('h1', null, 'Meine Fahrten'), el('button.quiet', { type: 'button', onclick: close }, 'Zurück')),
    rides.length
      ? el('ul', null, ...rides.map((ride) => {
        const s = rideStats(ride.samples)
        return el('li', null, el('button', { type: 'button', onclick: () => open(ride) },
          el('strong', null, programById(ride.programId).name),
          el('span', null, date(ride.startedAt), ride.simulated ? ', Simulator' : ''),
          el('span.figure', null, `${num(s.distance / 1000, 1)} km`), el('span.figure', null, clock(s.time)),
          el('span.figure', null, `${num(s.avgPower)} W`)))
      }))
      : el('p.empty', null, 'Noch keine Fahrten. Nach der ersten Fahrt findest du sie hier, samt FIT-Datei und Bild.'))
}

// --- Dialoge -----------------------------------------------------------------

export function settingsDialog(settings: Settings, save: (patch: Partial<Settings>) => void): HTMLDialogElement {
  const input = (id: keyof Settings, label: string, unit: string, min: number, max: number) =>
    el('label', null, el('span', null, label),
      el('span.unit', null, el('input', { type: 'number', name: id, value: String(settings[id]), min, max, required: true, step: 'any' }), unit))
  const sound = el('input', { type: 'checkbox', checked: settings.sound })
  const form = el('form', { method: 'dialog' },
    el('h2', null, 'Einstellungen'),
    input('riderKg', 'Dein Gewicht', 'kg', 30, 200), input('bikeKg', 'Gewicht des Rads', 'kg', 4, 30),
    input('ftp', 'FTP (Leistung, die du 1 Stunde hältst)', 'W', 50, 500),
    el('label', null, el('span', null, 'Töne im Spiel'), sound),
    el('div.go', null, el('button.primary', { value: 'save' }, 'Speichern'),
      el('button.quiet', { value: 'cancel', formNoValidate: true }, 'Abbrechen')))
  const dialog = el('dialog', null, form)
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'save') {
      const data = new FormData(form)
      save({ riderKg: Number(data.get('riderKg')), bikeKg: Number(data.get('bikeKg')), ftp: Number(data.get('ftp')), sound: sound.checked })
    }
    dialog.remove()
  })
  return dialog
}

export function confirmDialog(text: string, yes: string, done: () => void): HTMLDialogElement {
  const dialog = el('dialog', null, el('form', { method: 'dialog' }, el('h2', null, text),
    el('div.go', null, el('button.primary', { value: 'yes' }, yes), el('button.quiet', { value: 'no' }, 'Abbrechen'))))
  dialog.addEventListener('close', () => { if (dialog.returnValue === 'yes') done(); dialog.remove() })
  return dialog
}

/** Geräteliste der Mac-App; in Chrome übernimmt das der Browser. */
export class DevicePicker {
  private dialog: HTMLDialogElement | null = null
  private list = el('ul')

  constructor(private readonly pick: (id: string) => void) {}

  show(devices: FoundDevice[]) {
    if (!this.dialog) {
      this.dialog = el('dialog.picker', null, el('h2', null, 'Gefundene Geräte'), this.list,
        el('p.hint', null, 'Nichts dabei? Dreh kurz am Pedal und beende Zwift, OneLap Fit und andere Apps. Der Trainer erlaubt nur eine Verbindung.'),
        el('button.quiet', { type: 'button', onclick: () => this.dialog?.close() }, 'Abbrechen'))
      this.dialog.addEventListener('close', () => { this.pick(this.dialog?.returnValue ?? ''); this.hide() })
      document.body.append(this.dialog)
      this.dialog.showModal()
    }
    this.list.replaceChildren(...(devices.length
      ? devices.map((d) => el('li', null, el('button.secondary', { type: 'button', onclick: () => this.dialog?.close(d.id) }, d.name)))
      : [el('li.empty', null, 'Suche läuft …')]))
  }

  hide() {
    const d = this.dialog
    this.dialog = null
    d?.remove()
  }
}
