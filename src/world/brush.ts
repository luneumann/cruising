import * as THREE from 'three'

/**
 * Pinselstriche als Textur. Sie liegen auf den Oberflächen der Welt und ziehen mit ihr vorbei;
 * der Bildfilter in oil.ts fügt selbst keine Struktur hinzu.
 * Kanäle: R = Farbton des Strichs, G = Farbdicke, B = Relief (Licht auf den Borstenspuren). Striche laufen entlang u.
 */
const SIZE = 1024

function paintStrokes(): Uint8Array {
  const tone = new Float32Array(SIZE * SIZE).fill(0.5), height = new Float32Array(SIZE * SIZE).fill(0.5)
  let seed = 20261215
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  for (let n = 0; n < 2600; n++) {
    const cx = random() * SIZE, cy = random() * SIZE
    const length = 70 + random() * 130, width = 11 + random() * 17
    const slope = (random() - 0.5) * 0.36, bend = (random() - 0.5) * 0.0026
    const shade = 0.5 + (random() - 0.5) * 0.95
    // Jeder Strich hat eigene Borsten; wo wenig Farbe ist, reißt er am Ende auf
    const bristles = Array.from({ length: Math.ceil(width / 1.7) + 2 }, random)
    for (let i = 0; i < length; i++) {
      const t = i / length, x = i - length / 2
      const middle = cy + x * slope + x * x * bend
      const half = (width / 2) * Math.min(1, Math.sqrt(t * 9) + 0.15)
      for (let v = -Math.floor(half); v <= half; v++) {
        const q = (v + width / 2) / 1.7, k = Math.max(0, Math.floor(q)), f = q - k
        const b = bristles[k] * (1 - f) + bristles[k + 1] * f
        if (t > 0.55 && b < (t - 0.55) * 1.9) continue
        const at = ((Math.floor(middle + v) + SIZE * 2) % SIZE) * SIZE + ((Math.floor(cx + x) + SIZE * 2) % SIZE)
        tone[at] = shade + (b - 0.5) * 0.12
        // Am Rand schiebt der Pinsel einen kleinen Wulst auf
        height[at] = 0.25 + b * 0.5 + 0.25 * Math.abs(v / (half + 1)) ** 4
      }
    }
  }
  const out = new Uint8Array(SIZE * SIZE * 4)
  const h = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x
    const relief = (h(x, y - 1) - h(x, y + 1)) * 0.75 + (h(x - 1, y) - h(x + 1, y)) * 0.35
    const channels = [tone[i], height[i], 0.5 + relief * 0.8, 1]
    for (let c = 0; c < 4; c++) out[i * 4 + c] = Math.max(0, Math.min(255, Math.round(channels[c] * 255)))
  }
  return out
}

let texture: THREE.DataTexture | null = null
export function brushTexture(): THREE.DataTexture {
  if (texture) return texture
  texture = new THREE.DataTexture(paintStrokes(), SIZE, SIZE, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** Nach dieser Strecke (Meter) wiederholt sich alles. Hält die Zahlen klein, sonst zittern die Striche nach 30 km. */
export const REPEAT = 1024

/**
 * `strokes(p, dx, dy, dist)`: Striche an der Stelle p (Meter). In der Ferne werden sie in Verdopplungsschritten größer und
 * dabei weich überblendet, sonst wären sie hinten zu fein und vorn zu grob.
 * `strokeAlpha`: Relief, im Alphakanal an den Ölfilter übergeben. Alpha 1 heißt: keine Striche (Leuchten, Schrift).
 */
export const STROKES = `
  uniform sampler2D brushMap;
  vec3 strokes(vec2 p, vec2 dx, vec2 dy, float dist) {
    float level = clamp(log2(max(dist, 0.5) * 0.75), -2.0, 9.0), i = floor(level), f = smoothstep(0.15, 0.85, level - i);
    float a = exp2(-i), b = a * 0.5;
    vec3 s = mix(textureGrad(brushMap, p * a, dx * a, dy * a).rgb, textureGrad(brushMap, p * b + 0.37, dx * b, dy * b).rgb, f);
    // Überblenden macht flau; hier kommt der Kontrast zurück
    return (s - 0.5) / sqrt(f * f + (1.0 - f) * (1.0 - f)) + 0.5;
  }
  float strokeAlpha(vec3 s) { return clamp(0.4 + (s.b - 0.5) * 1.0, 0.0, 0.8); }`
