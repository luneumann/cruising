import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import './ui/styles.css'
import { rideToFit } from './core/fit'
import { buildPlan, programById, type Plan } from './core/programs'
import type { Ride } from './core/recorder'
import { FtmsTrainer } from './devices/ftmsTrainer'
import { Sensor } from './devices/sensors'
import { SimTrainer } from './devices/simTrainer'
import type { Trainer } from './devices/trainer'
import { keepAwake, onDevices, openUpload, pickDevice, saveFile } from './platform'
import { Session } from './session'
import { loadSettings, saveSettings, type Settings } from './settings'
import { play } from './sound'
import { deleteRide, listRides, saveRide } from './storage'
import { Hud } from './ui/hud'
import { menu } from './ui/menu'
import { confirmDialog, DevicePicker, history, settingsDialog, summary } from './ui/panels'
import { SHARE_H, SHARE_W, shareImage, toPng } from './ui/shareImage'
import { MOODS } from './world/moods'
import { SHOT_COUNT, World, type WorldState } from './world/world'

const ui = document.querySelector<HTMLElement>('#ui')!
const world = new World(document.querySelector<HTMLCanvasElement>('#scene')!)
const picker = new DevicePicker(pickDevice)
/** Beschleunigt nur den Simulator, zum Testen: ?speed=20 */
const testSpeed = Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1)

let settings = loadSettings()
let plan: Plan
let screen: 'menu' | 'ride' | 'sheet' = 'menu'
let trainer: Trainer | null = null
const sensors: { heartRate: Sensor | null; cadence: Sensor | null } = { heartRate: null, cadence: null }
let busy: 'trainer' | 'heartRate' | 'cadence' | null = null
let error: string | null = null
let session: Session | null = null
let hud: Hud | null = null
/** Fahrt der Vorschau im Menü */
let drift = 120
/** Uhr der Fahrt; läuft im Zeitraffer schneller als die echte */
let rideClock = Date.now()

const sound = (...args: Parameters<typeof play>) => { if (settings.sound) play(...args) }
const openDialog = (d: HTMLDialogElement) => { document.body.append(d); d.showModal() }

// --- Menü --------------------------------------------------------------------

function loadPlan() {
  plan = buildPlan(programById(settings.program), settings.length, settings.level)
  world.load(plan, settings.ftp)
  document.documentElement.style.setProperty('--accent', MOODS[plan.program.mood].accent)
}

function showMenu() {
  screen = 'menu'
  world.showcase = true
  ui.replaceChildren(menu({
    settings, plan, error,
    trainer: { name: trainer?.name ?? null, busy: busy === 'trainer' },
    heartRate: { name: sensors.heartRate?.name ?? null, busy: busy === 'heartRate' },
    cadence: { name: sensors.cadence?.name ?? null, busy: busy === 'cadence' },
  }, {
    change(patch) { updateSettings(patch); drift = 120 },
    device: (kind) => void toggleDevice(kind),
    start: startRide,
    demo() { trainer = new SimTrainer(); startRide() },
    history: () => void showHistory(),
    settings: () => openDialog(settingsDialog(settings, updateSettings)),
  }))
}

function updateSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch }
  saveSettings(settings)
  loadPlan()
  showMenu()
}

async function toggleDevice(kind: 'trainer' | 'heartRate' | 'cadence') {
  error = null
  if (kind === 'trainer' && trainer) {
    const old = trainer
    trainer = null
    void old.disconnect()
  } else if (kind !== 'trainer' && sensors[kind]) {
    sensors[kind]!.disconnect()
    sensors[kind] = null
  } else {
    busy = kind
    const refresh = () => { if (screen === 'menu') showMenu() }
    // requestDevice muss noch im Klick laufen, deshalb erst danach neu zeichnen
    const pending = kind === 'trainer' ? FtmsTrainer.connect() : Sensor.connect(kind)
    refresh()
    try {
      const device = await pending
      device.onChange = refresh
      if (kind === 'trainer') trainer = device as Trainer
      else sensors[kind] = device as Sensor
    } catch (e) {
      // NotFoundError heißt: Auswahl abgebrochen. Das ist kein Fehler.
      if ((e as DOMException).name !== 'NotFoundError') error = `Verbindung fehlgeschlagen: ${(e as Error).message}`
    } finally {
      busy = null
      picker.hide()
    }
  }
  if (screen === 'menu') showMenu()
}

onDevices((devices) => { if (busy) picker.show(devices) })

// --- Fahrt -------------------------------------------------------------------

function startRide() {
  if (!trainer) return
  loadPlan()
  screen = 'ride'
  world.showcase = false
  const ride = (session = new Session(plan, trainer, settings,
    () => ({ heartRate: sensors.heartRate?.value, cadence: sensors.cadence?.value }), {
      gate(result) {
        const index = plan.gates.indexOf(result.gate)
        world.gateResult(index, result.hit)
        hud?.gateResult(result)
        sound(result.hit ? 'hit' : 'miss', ride.game.streak)
      },
      boost() { hud?.say('Boost!', 1600, 'hit'); sound('boost') },
      finish() { sound('finish'); void endRide() },
      checkpoint: (r) => void saveRide(r).catch(console.error),
    }, testSpeed > 1 ? () => rideClock : undefined))
  hud = new Hud(session, { pause: () => session?.togglePause(), quit: () => void endRide(), boost: () => session?.fireBoost(), photo: takePhoto })
  ui.replaceChildren(hud.root)
  void keepAwake(true)
}

function takePhoto() {
  if (!session || session.halted) return
  session.photos.push(session.distance)
  hud?.say('Foto gemerkt, du findest es in der Auswertung', 1800)
}

async function endRide() {
  if (!session) return
  const ride = session.toRide()
  session = null
  hud = null
  void keepAwake(false)
  trainer?.setGrade(0)
  if (trainer?.simulated) trainer = null
  if (ride.samples.length < 20) { showMenu(); return }
  await saveRide(ride).catch((e) => console.error('Fahrt konnte nicht gespeichert werden', e))
  showSummary(ride)
}

// --- Auswertung --------------------------------------------------------------

/** Fotostellen: eigene Fotos zuerst, dann höchster Punkt und zwei feste Stellen. */
function photoSpots(ride: Ride): number[] {
  const end = ride.samples.at(-1)!.distance
  const top = ride.samples.reduce((a, b) => (b.elevation > a.elevation ? b : a)).distance
  return [...ride.photos, end * 0.35, Math.min(top, end - 5), end * 0.7].map((s) => Math.max(0, s))
}

function showSummary(ride: Ride, photo = 0) {
  screen = 'sheet'
  const program = programById(ride.programId)
  plan = buildPlan(program, ride.length, ride.level)
  const { accent } = MOODS[program.mood]
  document.documentElement.style.setProperty('--accent', accent)
  world.load(plan, ride.ftp)
  const spots = photoSpots(ride)
  const distance = spots[photo]
  const shot = world.capture({ distance, speed: 9, cadence: 0, effort: 0.5, boost: false }, SHARE_W, SHARE_H, photo % SHOT_COUNT)
  const image = shareImage(shot, ride, accent)
  const base = `cruising-${new Date(ride.startedAt).toLocaleString('sv-SE').slice(0, 16).replace(' ', '_').replace(':', '')}-${program.id}`
  const back = () => { loadPlan(); showMenu() }
  ui.replaceChildren(summary(ride, image, spots.length, photo, {
    async save(what) {
      return what === 'fit'
        ? saveFile(`${base}.fit`, rideToFit(ride), 'application/octet-stream')
        : saveFile(`${base}.png`, await toPng(image), 'image/png')
    },
    upload: openUpload,
    photo: (i) => showSummary(ride, i),
    close: back,
    remove: () => openDialog(confirmDialog('Fahrt endgültig löschen?', 'Löschen', () => void deleteRide(ride.id).then(back))),
  }))
}

async function showHistory() {
  const rides = (await listRides()).filter((r) => r.samples.length >= 20)
  screen = 'sheet'
  ui.replaceChildren(history(rides, (r) => showSummary(r), () => { loadPlan(); showMenu() }))
}

// --- Tastatur ----------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  if (screen !== 'ride' || !session || e.metaKey || e.ctrlKey) return
  const onButton = e.target instanceof HTMLButtonElement
  switch (e.key) {
    case ' ':
      if (onButton && session.paused) return
      session.fireBoost()
      break
    case 'Escape': session.togglePause(); break
    case 'ArrowUp': session.offset = Math.min(4, session.offset + 0.5); break
    case 'ArrowDown': session.offset = Math.max(-4, session.offset - 0.5); break
    case 'c': hud?.say(`Kamera: ${world.nextCamera()}`, 1200); break
    case 'f': takePhoto(); break
    case 'd': if (trainer instanceof SimTrainer) trainer.adjust(10); break
    case 'a': if (trainer instanceof SimTrainer) trainer.adjust(-10); break
    default: return
  }
  e.preventDefault()
})

// --- Bildschleife --------------------------------------------------------------

function tick(dt: number) {
  rideClock += dt * 1000
  session?.update(dt)
}

let last = performance.now()
function frame(now: number) {
  requestAnimationFrame(frame)
  world.adapt((now - last) / 1000)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  let state: WorldState | null = null
  if (screen === 'ride' && session) {
    const s = session
    const steps = trainer?.simulated ? testSpeed : 1
    for (let i = 0; i < steps && session; i++) tick(dt)
    if (session) hud?.update(trainer?.state === 'connected')
    const pedalling = s.power > 0 && !s.halted
    state = {
      distance: s.distance, speed: s.halted ? 0 : s.speed, effort: Math.min(1.3, s.power3s / settings.ftp),
      cadence: pedalling ? s.cadence ?? Math.max(60, 86 - s.grade * 2) : 0, boost: s.game.boostActive,
    }
  } else if (screen === 'menu') {
    drift = (drift + dt * 8.5) % Math.max(200, plan.course.length - 200)
    state = { distance: drift, speed: 8.5, cadence: 84, effort: 0.5, boost: false }
    const live = document.querySelector('#live-trainer')
    if (live && trainer && busy !== 'trainer') {
      live.textContent = trainer.state === 'connected' ? `${trainer.read().power} W` : 'verbindet neu …'
    }
    const pulse = document.querySelector('#live-heartRate')
    if (pulse && sensors.heartRate) pulse.textContent = sensors.heartRate.value ? `${sensors.heartRate.value} bpm` : 'warte …'
    const rpm = document.querySelector('#live-cadence')
    if (rpm && sensors.cadence) rpm.textContent = `${Math.round(sensors.cadence.value ?? 0)} rpm`
  }
  if (state) world.render(state, dt)
}

// Schriften zuerst laden: Kilometersteine und Bild werden auf Canvas gezeichnet
await Promise.all(['600 72px "Barlow Condensed"', '500 30px "Barlow"'].map((f) => document.fonts.load(f)))
loadPlan()
showMenu()
requestAnimationFrame(frame)
if (import.meta.env.DEV) Object.assign(window, { debug: { world, tick, get session() { return session }, get trainer() { return trainer } } })
