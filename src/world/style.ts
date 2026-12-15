import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'
import type { Mood } from './moods'

/**
 * Der gemalte Look, in zwei dünnen Schichten:
 *  1. `painted()`: Material mit drei harten Lichtstufen, deren Kanten wie Pinselstriche ausfransen.
 *  2. `InkPass`: ein Bildschritt für Tuschekonturen, farbige Schatten, Raster und den Boost-Effekt.
 * Bewusst keine Texturen und keine schwereren Modelle.
 */

const NOISE = `
  float styleHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float styleNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(styleHash(i), styleHash(i + vec2(1, 0)), f.x), mix(styleHash(i + vec2(0, 1)), styleHash(i + vec2(1, 1)), f.x), f.y) * 2.0 - 1.0;
  }`

export interface PaintOptions {
  color?: THREE.ColorRepresentation
  vertexColors?: boolean
  map?: THREE.Texture
  /** Für bewegte Figuren: Pinselstriche kleben am Körper statt an der Welt, dazu ein Lichtsaum */
  figure?: { rim: THREE.ColorRepresentation }
}

export function painted({ figure, ...params }: PaintOptions): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial(params)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: new THREE.Color(figure?.rim ?? '#000') }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaint;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 paintPosition = vec4(transformed, 1.0);
        ${figure ? 'vPaint = paintPosition.xyz * 9.0;' : `
        #ifdef USE_INSTANCING
          paintPosition = instanceMatrix * paintPosition;
        #endif
        vPaint = (modelMatrix * paintPosition).xyz;`}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPaint;
        uniform vec3 rimColor;
        float brush = 0.0;
        ${NOISE}`)
      .replace('#include <gradientmap_pars_fragment>', `
        vec3 getGradientIrradiance(vec3 normal, vec3 lightDirection) {
          float l = dot(normal, lightDirection) * 0.5 + 0.5 + brush * 0.075;
          return vec3(0.10 + 0.42 * smoothstep(0.50, 0.525, l) + 0.48 * smoothstep(0.70, 0.725, l));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Schräge, langgezogene Striche in zwei Größen; in der Ferne ausgeblendet, sonst flimmert es
        vec2 stroke = vec2(vPaint.x * 0.9 + vPaint.y * 0.8, vPaint.z * 0.9 - vPaint.y * 0.5);
        stroke = vec2(stroke.x + stroke.y * 0.6, (stroke.y - stroke.x * 0.6) * 0.22);
        float calm = 1.0 - smoothstep(0.25, 1.1, max(fwidth(stroke.x), fwidth(stroke.y)));
        brush = styleNoise(stroke * 0.35) * 0.65 + styleNoise(stroke * 1.4 + 7.0) * 0.45 * calm;
        diffuseColor.rgb *= 1.0 + brush * ${figure ? '0.05' : '0.11'};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.84, 1.14), smoothstep(0.1, -0.5, brush) * 0.6);`)
      .replace('#include <opaque_fragment>', `
        ${figure ? `float rim = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
        outgoingLight += rimColor * smoothstep(0.50, 0.58, rim + brush * 0.06) * (0.45 + 0.75 * smoothstep(-0.3, 0.6, normal.y));` : ''}
        #include <opaque_fragment>`)
  }
  // Ohne eigenen Schlüssel würde three.js beide Varianten im Shader-Cache verwechseln
  material.customProgramCacheKey = () => (figure ? 'paint-figure' : 'paint-world')
  return material
}

export class InkPass extends Pass {
  private readonly quad: FullScreenQuad
  private readonly material: THREE.ShaderMaterial

  constructor() {
    super()
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, pixel: { value: new THREE.Vector2() },
        scale: { value: 1 }, ink: { value: new THREE.Color() }, shadow: { value: new THREE.Color() },
        light: { value: new THREE.Color() }, accent: { value: new THREE.Color() }, dots: { value: 0 },
        boost: { value: 0 }, time: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDiffuse, tDepth;
        uniform vec2 pixel;
        uniform vec3 ink, shadow, light, accent;
        uniform float scale, dots, boost, time;
        ${NOISE}
        float depth(vec2 o) { return texture2D(tDepth, vUv + o * pixel).x; }
        void main() {
          vec2 fromCenter = vUv - vec2(0.5, 0.52);
          vec3 color;
          if (boost > 0.01) {
            // Farbversatz nur am Bildrand, die Mitte bleibt scharf
            vec2 shift = fromCenter * dot(fromCenter, fromCenter) * 0.026 * boost;
            color = vec3(texture2D(tDiffuse, vUv + shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - shift).b);
          } else color = texture2D(tDiffuse, vUv).rgb;

          // Farbige Schatten und warme Lichter statt Grau
          float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
          color = mix(color, lum * shadow * 3.2 + shadow * 0.03, (1.0 - smoothstep(0.0, 0.24, lum)) * 0.5);
          color *= mix(vec3(1.0), light, smoothstep(0.3, 0.9, lum) * 0.5);

          float d = depth(vec2(0.0));
          // Druckraster in den dunklen Tönen, nicht im Himmel
          if (dots > 0.0 && d < 1.0) {
            vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (vUv / pixel) / (5.0 * scale);
            float size = (1.0 - smoothstep(0.02, 0.2, lum)) * 0.4;
            color += accent * dots * smoothstep(size, size - 0.16, length(fract(g) - 0.5)) * step(0.05, size) * 0.05;
          }

          // Kontur: der Tiefenpuffer ist auf ebenen Flächen linear, sein Laplace-Wert also nur an Kanten ungleich null
          if (d < 1.0) {
            float w = scale * (1.0 + 0.35 * styleNoise(vUv / pixel * 0.02));
            float edge = abs(depth(vec2(w, 0.0)) + depth(vec2(-w, 0.0)) - 2.0 * d) + abs(depth(vec2(0.0, w)) + depth(vec2(0.0, -w)) - 2.0 * d);
            float near = 1.0 - d;
            float line = smoothstep(0.035, 0.11, edge / max(near, 1e-6));
            // Ferne Konturen lösen sich im Dunst auf
            line *= smoothstep(0.0006, 0.004, near);
            color = mix(color, ink, line * 0.85);
          }

          if (boost > 0.01) {
            float a = atan(fromCenter.y, fromCenter.x) * 34.0;
            float streak = smoothstep(0.62, 0.9, styleNoise(vec2(a, floor(time * 14.0) * 3.7)));
            color += accent * streak * smoothstep(0.36, 0.75, length(fromCenter)) * boost * 0.55;
          }
          gl_FragColor = vec4(color, 1.0);
        }`,
    })
    this.quad = new FullScreenQuad(this.material)
  }

  setMood(mood: Mood) {
    const u = this.material.uniforms
    u.ink.value.set(mood.ink.line)
    u.shadow.value.set(mood.ink.shadow)
    u.light.value.set(mood.ink.light)
    u.accent.value.set(mood.accent)
    u.dots.value = mood.ink.dots
  }

  update(time: number, boost: number) {
    this.material.uniforms.time.value = time
    this.material.uniforms.boost.value = boost
  }

  override setSize(width: number, height: number) {
    this.material.uniforms.pixel.value.set(1 / width, 1 / height)
    // Strichstärke relativ zur Bildhöhe, damit Fenster und Foto gleich aussehen
    this.material.uniforms.scale.value = Math.max(1, height / 900)
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.material.uniforms.tDiffuse.value = read.texture
    this.material.uniforms.tDepth.value = read.depthTexture
    renderer.setRenderTarget(this.renderToScreen ? null : write)
    this.quad.render(renderer)
  }

  override dispose() {
    this.material.dispose()
    this.quad.dispose()
  }
}
