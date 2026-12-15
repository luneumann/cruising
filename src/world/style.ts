import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'
import { brushTexture, REPEAT, STROKES } from './brush'
import type { Mood } from './moods'

/**
 * Der gemalte Look, in drei Schichten:
 *  1. `painted()`/`unlit()`: Materialien mit Pinselstrichen auf der Oberfläche (brush.ts). Die Striche brechen Farbe und Schattenkanten auf.
 *  2. `InkPass`: zarte Konturen, farbige Schatten, Boost-Effekt.
 *  3. `OilPass` (oil.ts): zieht alles zu Farbflecken zusammen und beleuchtet das Relief der Striche.
 */

export interface PaintOptions {
  color?: THREE.ColorRepresentation
  vertexColors?: boolean
  map?: THREE.Texture
  /** Für bewegte Figuren: feinere Striche, die am Körper kleben statt an der Welt, dazu ein Lichtsaum */
  figure?: { rim: THREE.ColorRepresentation }
  /** Striche folgen dem Geometrie-Attribut `flow` (Meter längs, Meter quer), z. B. der Straße */
  flow?: boolean
}

/** Legt Pinselstriche auf ein eingebautes Material. Danach stehen `stroke` (Farbton, Dicke, Relief) und `brush` (-1..1) bereit. */
function addStrokes(shader: THREE.WebGLProgramParametersWithUniforms, where: 'world' | 'figure' | 'flow') {
  shader.uniforms.brushMap = { value: brushTexture() }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      varying vec3 vPaint, vPaintNormal;
      varying float vPaintDistance;
      ${where === 'flow' ? 'attribute vec2 flow;' : ''}`)
    .replace('#include <project_vertex>', `#include <project_vertex>
      vPaintDistance = length(mvPosition.xyz);
      ${where === 'flow' ? 'vPaint = vec3(flow, 0.0); vPaintNormal = vec3(0.0, 1.0, 0.0);'
        : where === 'figure' ? 'vPaint = position; vPaintNormal = normal;' : `
      vec4 paintPosition = vec4(transformed, 1.0);
      vPaintNormal = normal;
      #ifdef USE_INSTANCING
        paintPosition = instanceMatrix * paintPosition;
        vPaintNormal = mat3(instanceMatrix) * vPaintNormal;
      #endif
      vPaint = mat3(modelMatrix) * paintPosition.xyz + mod(modelMatrix[3].xyz, ${REPEAT.toFixed(1)});
      vPaintNormal = mat3(modelMatrix) * vPaintNormal;`}`)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vPaint, vPaintNormal;
      varying float vPaintDistance;
      float brush = 0.0;
      vec3 stroke = vec3(0.5);
      ${STROKES}
      vec3 strokesOn(vec2 p, float dist) { return strokes(p, dFdx(p), dFdy(p), dist); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      ${where === 'flow' ? 'stroke = strokesOn(vPaint.xy, vPaintDistance);' : `
      vec3 side = pow(abs(normalize(vPaintNormal)), vec3(5.0));
      side /= side.x + side.y + side.z;
      vec2 top = vPaint.zx;
      ${where === 'world' ? `// Striche schwingen in weiten Bögen durchs Gelände; Perioden passen in REPEAT
      top += 1.7 * sin(vPaint.xz * 0.300660) + 12.0 * sin(vPaint.xz * 0.0368155 + 1.0);` : ''}
      float far = vPaintDistance * ${where === 'figure' ? '0.4' : '1.0'};
      stroke = strokesOn(top, far) * side.y + strokesOn(vPaint.yz, far) * side.x + strokesOn(vPaint.yx, far) * side.z;`}
      brush = (stroke.r - 0.5) * 1.7 + (stroke.g - 0.5) * 0.5;
      diffuseColor.rgb *= 1.0 + brush * ${where === 'figure' ? '0.13' : '0.2'};
      // Einzelne Striche kippen ins Kühle, andere ins Warme
      diffuseColor.rgb *= mix(vec3(0.86, 0.93, 1.16), vec3(1.10, 1.02, 0.86), smoothstep(0.15, 0.85, fract(stroke.r * 3.7)));`)
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = strokeAlpha(stroke);')
}

export function painted({ figure, flow, ...params }: PaintOptions): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial(params)
  const where = figure ? 'figure' : flow ? 'flow' : 'world'
  material.onBeforeCompile = (shader) => {
    addStrokes(shader, where)
    shader.uniforms.rimColor = { value: new THREE.Color(figure?.rim ?? '#000') }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <gradientmap_pars_fragment>', `
        uniform vec3 rimColor;
        vec3 getGradientIrradiance(vec3 normal, vec3 lightDirection) {
          // Drei Lichtstufen; die Striche verschieben die Grenze und machen sie zur Pinselkante
          float l = dot(normal, lightDirection) * 0.5 + 0.5 + brush * ${where === 'flow' ? '0.045' : '0.085'};
          ${figure ? '// Am Körper weichere Übergänge: modelliert die Form, statt sie in Comicflächen zu teilen\n          return vec3(0.12 + 0.40 * smoothstep(0.40, 0.62, l) + 0.48 * smoothstep(0.60, 0.92, l));'
            : 'return vec3(0.10 + 0.42 * smoothstep(0.48, 0.54, l) + 0.48 * smoothstep(0.68, 0.75, l));'}
        }`)
      .replace('#include <opaque_fragment>', `
        ${figure ? `float rim = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
        outgoingLight += rimColor * smoothstep(0.62, 0.95, rim + brush * 0.08) * (0.2 + 0.5 * smoothstep(-0.3, 0.6, normal.y));` : ''}
        #include <opaque_fragment>`)
  }
  // Ohne eigenen Schlüssel würde three.js die Varianten im Shader-Cache verwechseln
  material.customProgramCacheKey = () => `paint-${where}`
  return material
}

/** Unbeleuchtete Farbe mit Strichen, für Fahrbahnmarkierungen */
export function unlit(color: THREE.ColorRepresentation): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color })
  material.onBeforeCompile = (shader) => addStrokes(shader, 'flow')
  material.customProgramCacheKey = () => 'unlit-flow'
  return material
}

export class InkPass extends Pass {
  private readonly quad: FullScreenQuad
  private readonly material: THREE.ShaderMaterial
  /** Gezeichnete Szene mit Tiefe */
  source!: THREE.WebGLRenderTarget

  constructor() {
    super()
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, pixel: { value: new THREE.Vector2() },
        scale: { value: 1 }, ink: { value: new THREE.Color() }, shadow: { value: new THREE.Color() },
        light: { value: new THREE.Color() }, accent: { value: new THREE.Color() }, 
        boost: { value: 0 }, time: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDiffuse, tDepth;
        uniform vec2 pixel;
        uniform vec3 ink, shadow, light, accent;
        uniform float scale, boost, time;
        float styleHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float styleNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(styleHash(i), styleHash(i + vec2(1, 0)), f.x), mix(styleHash(i + vec2(0, 1)), styleHash(i + vec2(1, 1)), f.x), f.y) * 2.0 - 1.0;
        }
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
          // Kontur: der Tiefenpuffer ist auf ebenen Flächen linear, sein Laplace-Wert also nur an Kanten ungleich null
          if (d < 1.0) {
            float w = scale;
            float edge = abs(depth(vec2(w, 0.0)) + depth(vec2(-w, 0.0)) - 2.0 * d) + abs(depth(vec2(0.0, w)) + depth(vec2(0.0, -w)) - 2.0 * d);
            float near = 1.0 - d;
            float line = smoothstep(0.035, 0.11, edge / max(near, 1e-6));
            // Ferne Konturen lösen sich im Dunst auf
            line *= smoothstep(0.0006, 0.004, near);
            color = mix(color, ink, line * 0.5);
          }

          if (boost > 0.01) {
            float a = atan(fromCenter.y, fromCenter.x) * 34.0;
            float streak = smoothstep(0.62, 0.9, styleNoise(vec2(a, floor(time * 14.0) * 3.7)));
            color += accent * streak * smoothstep(0.36, 0.75, length(fromCenter)) * boost * 0.55;
          }
          gl_FragColor = vec4(color, texture2D(tDiffuse, vUv).a);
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

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
    this.material.uniforms.tDiffuse.value = this.source.texture
    this.material.uniforms.tDepth.value = this.source.depthTexture
    renderer.setRenderTarget(this.renderToScreen ? null : write)
    this.quad.render(renderer)
  }

  override dispose() {
    this.material.dispose()
    this.quad.dispose()
  }
}
