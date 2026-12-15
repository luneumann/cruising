let ctx: AudioContext | null = null

function tone(freq: number, at: number, length: number, volume = 0.12, type: OscillatorType = 'sine') {
  const start = ctx!.currentTime + at
  const osc = ctx!.createOscillator(), gain = ctx!.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(gain).connect(ctx!.destination)
  osc.start(start)
  osc.stop(start + length)
}

/** `step` hebt den Trefferton mit jeder Serie etwas an. */
export function play(name: 'hit' | 'miss' | 'boost' | 'finish', step = 0) {
  ctx ??= new AudioContext()
  void ctx.resume()
  const up = 2 ** (Math.min(step, 8) / 12)
  if (name === 'hit') { tone(523 * up, 0, 0.35); tone(784 * up, 0.08, 0.5) }
  if (name === 'miss') tone(165, 0, 0.35, 0.1, 'triangle')
  if (name === 'boost') [392, 523, 659, 1046].forEach((f, i) => tone(f, i * 0.06, 0.5, 0.09))
  if (name === 'finish') [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.15, 0.9))
}
