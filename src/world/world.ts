import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { Plan } from '../core/programs'
import { Markers } from './markers'
import { MOODS, type Mood } from './moods'
import { Rider } from './rider'
import { OilPass } from './oil'
import { InkPass } from './style'
import { createSea, createSky } from './sky'
import { groundHeight, Terrain } from './terrain'

const LANE = 1.6

export interface WorldState {
  distance: number
  speed: number
  /** Nur für die Beinbewegung */
  cadence: number
  /** 0..1 Anstrengung relativ zur FTP */
  effort: number
  boost: boolean
}

export const CAMERAS = ['Verfolger', 'Nah', 'Seite', 'Weit'] as const

/** Zeichnet die Szene in ein eigenes Ziel. Nur dieses ist kantengeglättet; in den Filterschritten danach kostet das nur Zeit. */
class ScenePass extends Pass {
  readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
  constructor(public scene: THREE.Scene, private readonly camera: THREE.Camera) {
    super()
    this.needsSwap = false
  }
  override setSize(w: number, h: number) { this.target.setSize(w, h) }
  override render(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene, this.camera)
  }
}

/** Bildausschnitte fürs Teilen: Abstand, Höhe, seitlicher Versatz, Blickpunkt nach vorn */
const SHOTS = [[4.4, 1.5, -1.7, 2], [8.5, 3.4, -2.6, 6], [-4.2, 1.1, -2.2, -0.5]] as const
export const SHOT_COUNT = SHOTS.length

/** Die komplette 3D-Szene zu einem Plan. `load` tauscht sie aus, `render` zeichnet ein Bild. */
export class World {
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 3000)
  private readonly composer: EffectComposer
  private readonly renderPass: ScenePass
  private readonly bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.6, 0.95)
  private readonly ink = new InkPass()
  private scene = new THREE.Scene()
  private plan: Plan | null = null
  private mood: Mood = MOODS.coast
  private terrain: Terrain | null = null
  private rider: Rider | null = null
  private markers: Markers | null = null
  private sea: ReturnType<typeof createSea> | null = null
  private sun = new THREE.DirectionalLight()
  private sunDirection = new THREE.Vector3()
  private boostAmount = 0
  private time = 0
  private readonly eye = new THREE.Vector3()
  private cameraReady = false
  private slowFrames = 0
  cameraIndex = 0
  private readonly oil = new OilPass()
  private shot: readonly [number, number, number, number] | null = null
  /** Im Menü kreist die Kamera langsam um den Fahrer. */
  showcase = true

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    this.renderer.shadowMap.enabled = true
    this.renderer.toneMapping = THREE.NeutralToneMapping
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
    this.composer = new EffectComposer(this.renderer, target)
    this.renderPass = new ScenePass(this.scene, this.camera)
    this.composer.addPass(this.renderPass)
    this.ink.source = this.renderPass.target
    this.composer.addPass(this.ink)
    this.composer.addPass(this.oil)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }

  private resize(w = window.innerWidth, h = window.innerHeight) {
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
    // Das Leuchten ist ohnehin weich: halbe Auflösung spart auf dem M3 rund 5 ms pro Bild
    const ratio = this.renderer.getPixelRatio()
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2)
  }

  /** Senkt die Auflösung schrittweise, wenn der Rechner nicht hinterherkommt. */
  adapt(frameSeconds: number) {
    if (!document.hasFocus() || frameSeconds > 0.2) { this.slowFrames = 0; return }
    this.slowFrames = Math.max(0, this.slowFrames + (frameSeconds > 0.0195 ? 1 : -0.5))
    const ratio = this.renderer.getPixelRatio()
    if (this.slowFrames < 60 || ratio <= 1) return
    this.slowFrames = 0
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.15))
    this.resize()
  }

  load(plan: Plan, ftp: number) {
    this.terrain?.dispose()
    this.plan = plan
    const mood = (this.mood = MOODS[plan.program.mood])
    const scene = (this.scene = new THREE.Scene())
    this.renderPass.scene = scene
    scene.fog = new THREE.Fog(mood.fog.color, mood.fog.near, mood.fog.far)
    this.renderer.toneMappingExposure = mood.exposure
    this.bloom.strength = mood.bloom
    this.ink.setMood(mood)

    const sky = createSky(mood)
    this.sunDirection = sky.sunDirection
    scene.add(sky.mesh, new THREE.HemisphereLight(mood.ambient.sky, mood.ambient.ground, mood.ambient.intensity))
    this.sun = new THREE.DirectionalLight(mood.sun.color, mood.sun.intensity)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.03
    const cam = this.sun.shadow.camera
    cam.left = cam.bottom = -45
    cam.right = cam.top = 45
    cam.near = 1
    cam.far = 320
    scene.add(this.sun, this.sun.target)

    this.terrain = new Terrain(plan.course, mood)
    this.rider = new Rider(mood)
    this.markers = new Markers(plan, mood, ftp)
    this.sea = mood.terrain === 'coast' ? createSea(mood, sky.sunDirection) : null
    if (this.sea) scene.add(this.sea)
    scene.add(this.terrain.group, this.rider.group, this.markers.group)
    this.boostAmount = 0
    this.cameraReady = false
  }

  gateResult(index: number, hit: boolean) { this.markers?.gateResult(index, hit) }

  nextCamera(): string {
    this.cameraIndex = (this.cameraIndex + 1) % CAMERAS.length
    return CAMERAS[this.cameraIndex]
  }

  render(state: WorldState, dt: number) {
    const { plan, terrain, rider, markers } = this
    if (!plan || !terrain || !rider || !markers) return
    this.time += dt
    const { course } = plan
    const s = state.distance
    terrain.update(s)
    markers.update(s, this.time)

    const p = course.pointAt(s)
    const right = new THREE.Vector3(Math.cos(p.heading), 0, Math.sin(p.heading))
    rider.group.position.set(p.x, p.elevation, p.z).addScaledVector(right, LANE)
    rider.group.rotation.set(Math.atan(course.gradeAt(s) / 100), -p.heading, 0, 'YXZ')
    const curve = (course.headingAt(s + 3) - course.headingAt(Math.max(0, s - 3))) / 6
    rider.update(dt, state.speed, state.cadence, curve, course.gradeAt(s), state.effort, this.boostAmount)


    this.boostAmount += ((state.boost ? 1 : 0) - this.boostAmount) * Math.min(1, dt * 2.5)
    this.bloom.strength = this.mood.bloom + this.boostAmount * 0.25
    this.ink.update(this.time, this.boostAmount)
    this.placeCamera(s, rider.group.position, dt)

    this.sun.target.position.copy(rider.group.position).addScaledVector(right, 4)
    this.sun.target.position.z -= 18
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDirection, 150)
    if (this.sea) {
      this.sea.position.set(p.x, -13, p.z)
      this.sea.material.uniforms.time.value = this.time
    }
    this.composer.render()
  }

  private placeCamera(s: number, rider: THREE.Vector3, dt: number) {
    const { course } = this.plan!
    const h = course.headingAt(s)
    const forward = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h))
    const right = new THREE.Vector3(Math.cos(h), 0, Math.sin(h))
    const want = rider.clone()
    const look = rider.clone()
    if (this.shot) {
      const [back, up, side, aim] = this.shot
      want.addScaledVector(forward, -back).addScaledVector(right, side)
      want.y += up
      look.addScaledVector(forward, aim)
      look.y += 1.1
    } else if (this.showcase) {
      const a = Math.sin(this.time * 0.06) * 0.35 - 0.5
      want.addScaledVector(forward, -Math.cos(a) * 5.4).addScaledVector(right, Math.sin(a) * 5.4)
      want.y += 1.5
      // Fahrer rechts im Bild, links bleibt Platz fürs Menü
      look.addScaledVector(forward, 2).addScaledVector(right, -1.9)
      look.y += 1.25
    } else {
      const ahead = course.pointAt(s + 14)
      const aheadPoint = new THREE.Vector3(ahead.x + right.x * LANE, ahead.elevation, ahead.z + right.z * LANE)
      const name = CAMERAS[this.cameraIndex]
      if (name === 'Seite') {
        want.addScaledVector(right, -4.6).addScaledVector(forward, 1.2)
        want.y += 1.1
        look.y += 0.95
      } else {
        const [back, up, side] = name === 'Nah' ? [3.1, 1.55, 0.7] : name === 'Weit' ? [13, 5.4, -1.2] : [4.9, 2.0, -0.9]
        // Die Kamera schwingt in Kurven nach außen und wandert auf Geraden langsam: der Fahrer ist nie nur ein Rücken
        const bend = Math.max(-1, Math.min(1, (course.headingAt(s + 22) - h) * 2.4))
        const swing = -bend * back * 0.42 + Math.sin(this.time * 0.13) * back * 0.16
        want.addScaledVector(forward, -back + this.boostAmount * 0.7).addScaledVector(right, side + swing)
        want.y += up - this.boostAmount * 0.45
        look.lerp(aheadPoint, 0.75)
        // Etwas nach unten blicken: hebt den Fahrer über die Zahlen am unteren Rand
        look.y += 0.25
      }
    }
    // Nie unter die Straße oder ins Gelände geraten, auch nicht an steilen Stellen
    const relative = want.clone().sub(rider)
    const behind = s + relative.dot(forward)
    const lateral = relative.dot(right) + LANE
    want.y = Math.max(want.y, groundHeight(course, this.mood, Math.max(0, behind), lateral) + 0.9)

    // Nur den Abstand zum Fahrer glätten, sonst hinkt die Kamera bei Tempo hinterher
    const offset = want.sub(rider)
    if (this.cameraReady) this.eye.lerp(offset, Math.min(1, dt * 3.5))
    else { this.eye.copy(offset); this.cameraReady = true }
    this.camera.position.copy(rider).add(this.eye)
    this.camera.fov = 52 + this.boostAmount * 11
    this.camera.updateProjectionMatrix()
    this.camera.lookAt(look)
    if (!this.shot && !this.showcase) this.camera.rotateZ(this.rider!.roll * 0.3)
  }

  /** Foto an einer beliebigen Stelle der Strecke, unabhängig von Fenster und laufender Fahrt. */
  capture(state: WorldState, width: number, height: number, shot: number | readonly [number, number, number, number]): HTMLCanvasElement {
    const ratio = this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(1)
    this.resize(width, height)
    this.shot = typeof shot === 'number' ? SHOTS[shot % SHOTS.length] : shot
    this.cameraReady = false
    this.terrain?.update(state.distance, true)
    this.render(state, 0)
    const copy = document.createElement('canvas')
    copy.width = width
    copy.height = height
    copy.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0, width, height)
    this.shot = null
    this.cameraReady = false
    this.renderer.setPixelRatio(ratio)
    this.resize()
    return copy
  }
}
