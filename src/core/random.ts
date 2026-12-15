/** Kleiner, reproduzierbarer Zufall: gleiche Saat = gleiche Strecke. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const fade = (t: number) => t * t * (3 - 2 * t)

/** Value Noise, -1..1 */
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y)
  const u = fade(x - xi), v = fade(y - yi)
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u
  const bottom = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u
  return (top * (1 - v) + bottom * v) * 2 - 1
}

export function fbm(x: number, y: number, octaves = 3): number {
  let sum = 0, amp = 0.5
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y) * amp
    x *= 2.03; y *= 2.03; amp *= 0.5
  }
  return sum
}
