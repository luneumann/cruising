type Child = Node | string | null | undefined | false
type Props = Record<string, unknown>

/** Kleiner Elementbauer: el('button.primary', { onclick }, 'Text') */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split('.')
  const node = document.createElement(name) as HTMLElementTagNameMap[K]
  if (classes.length) node.className = classes.join(' ')
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key in node) (node as unknown as Props)[key] = value
    else if (value !== false && value != null) node.setAttribute(key, String(value))
  }
  node.append(...children.filter((c): c is Node | string => !!c || c === ''))
  return node
}

export const num = (v: number, digits = 0) =>
  v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export function clock(seconds: number): string {
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Pfade für ein Höhenprofil in einer Box der Größe w × h. */
export function profilePaths(values: number[], w: number, h: number, minRange = 40) {
  const lo = Math.min(...values), range = Math.max(minRange, Math.max(...values) - lo)
  const line = values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * w).toFixed(1)} ${(h - ((v - lo) / range) * h).toFixed(1)}`)
    .join('')
  return { line, area: `${line}L${w} ${h + 2}L0 ${h + 2}Z` }
}

export function svg(markup: string, className: string, viewBox: string): SVGSVGElement {
  const holder = document.createElement('div')
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="${className}" viewBox="${viewBox}" preserveAspectRatio="none" aria-hidden="true">${markup}</svg>`
  return holder.firstElementChild as SVGSVGElement
}
