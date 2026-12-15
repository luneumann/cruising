import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'

/**
 * Ölgemälde: Kuwahara-Filter, der Farben entlang der Bildformen zu Flecken zusammenzieht.
 * Alles hier richtet sich nach dem Bildinhalt. Kein Rauschen in Bildschirmkoordinaten, sonst klebt die
 * Struktur wie eine Scheibe vor der Landschaft. Die Striche selbst kommen aus brush.ts.
 */
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** Strichrichtung aus dem Bild: xy Richtung, z wie länglich der Fleck wird */
const FIELD = `
  vec3 field(vec2 uv) {
    vec3 t = texture2D(tensor, uv).xyz;
    float root = sqrt(max((t.x - t.y) * (t.x - t.y) + 4.0 * t.z * t.z, 0.0));
    float l1 = 0.5 * (t.x + t.y + root), l2 = 0.5 * (t.x + t.y - root);
    vec2 v = vec2(l1 - t.x, -t.z);
    vec2 dir = length(v) > 1e-7 ? normalize(v) : vec2(1.0, 0.0);
    if (dir.x < 0.0) dir = -dir;
    return vec3(dir, l1 + l2 > 0.0 ? (l1 - l2) / (l1 + l2) * smoothstep(0.0001, 0.002, l1) : 0.0);
  }`

export class OilPass extends Pass {
  private readonly quad = new FullScreenQuad()
  private readonly a = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private readonly b = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private readonly c = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private readonly full = new THREE.Vector2()

  private readonly tensor = make(`
    vec3 c(float x, float y) { return sqrt(clamp(texture2D(map, vUv + vec2(x, y) * pixel).rgb, 0.0, 1.5)); }
    void main() {
      vec3 u = (-c(-1.,-1.) - 2.*c(-1.,0.) - c(-1.,1.) + c(1.,-1.) + 2.*c(1.,0.) + c(1.,1.)) / 4.;
      vec3 v = (-c(-1.,-1.) - 2.*c(0.,-1.) - c(1.,-1.) + c(-1.,1.) + 2.*c(0.,1.) + c(1.,1.)) / 4.;
      gl_FragColor = vec4(dot(u,u), dot(v,v), dot(u,v), 1.0);
    }`)
  private readonly blur = make(`
    void main() {
      vec4 s = vec4(0.0); float w = 0.0;
      for (int i = -2; i <= 2; i++) { float g = exp(-float(i*i) / 2.5); s += texture2D(map, vUv + float(i) * pixel) * g; w += g; }
      gl_FragColor = s / w;
    }`)
  /** Farbflecken in halber Auflösung: hier steckt fast die ganze Rechenzeit */
  private readonly smear = make(`
    ${FIELD}
    vec3 get(vec2 uv) { return sqrt(clamp(texture2D(map, uv).rgb, 0.0, 9.0)); }
    void main() {
      vec3 f = field(vUv);
      vec2 dir = f.xy;
      float R = 3.0 * scale, ea = R * (1.0 + f.z), eb = R / (1.0 + f.z);
      const int N = 8;
      vec4 m[N]; vec3 s[N];
      for (int k = 0; k < N; k++) { m[k] = vec4(0.0); s[k] = vec3(0.0); }
      float zeta = 2.0 / 7.0, zc = 0.58, eta = (zeta + cos(zc)) / (sin(zc) * sin(zc));
      for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
        vec2 q = vec2(float(i), float(j)) / 3.2;
        float d = dot(q, q);
        if (d > 1.0) continue;
        vec3 c = get(vUv + (dir * q.x * ea + vec2(-dir.y, dir.x) * q.y * eb) * pixel);
        float w[N]; float sum = 0.0, z;
        float xx = zeta - eta * q.x * q.x, yy = zeta - eta * q.y * q.y;
        z = max(0.0, q.y + xx); w[0] = z*z; z = max(0.0, -q.x + yy); w[2] = z*z; z = max(0.0, -q.y + xx); w[4] = z*z; z = max(0.0, q.x + yy); w[6] = z*z;
        q = 0.70710678 * vec2(q.x - q.y, q.x + q.y);
        xx = zeta - eta * q.x * q.x; yy = zeta - eta * q.y * q.y;
        z = max(0.0, q.y + xx); w[1] = z*z; z = max(0.0, -q.x + yy); w[3] = z*z; z = max(0.0, -q.y + xx); w[5] = z*z; z = max(0.0, q.x + yy); w[7] = z*z;
        for (int k = 0; k < N; k++) sum += w[k];
        float g = exp(-3.125 * d) / max(sum, 1e-6);
        for (int k = 0; k < N; k++) { float wk = w[k] * g; m[k] += vec4(c * wk, wk); s[k] += c * c * wk; }
      }
      vec4 o = vec4(0.0);
      for (int k = 0; k < N; k++) {
        vec3 mean = m[k].rgb / max(m[k].w, 1e-6), var = abs(s[k] / max(m[k].w, 1e-6) - mean * mean);
        float w = 1.0 / (1.0 + pow(900.0 * (var.r + var.g + var.b), 4.0));
        o += vec4(mean * w, w);
      }
      gl_FragColor = vec4(o.rgb / o.w, 1.0);
    }`)
  /** Volle Auflösung: Relief der Striche aus dem Alphakanal, das auch die Kanten ausfranst */
  private readonly relief = make(`
    uniform sampler2D scene;
    ${FIELD}
    float paint(vec2 uv) { float a = texture2D(scene, uv).a; return a > 0.85 ? 0.0 : a - 0.4; }
    void main() {
      float h = paint(vUv);
      vec2 dir = field(vUv).xy;
      vec2 uv = vUv + vec2(-dir.y, dir.x) * h * 5.0 * scale * pixel;
      // Etwas scharfes Bild dazu: nimmt den Flecken die Treppenstufen und erhält Gesicht und Rad
      vec3 color = mix(texture2D(map, uv).rgb, sqrt(clamp(texture2D(scene, uv).rgb, 0.0, 9.0)), 0.45);
      color *= 1.0 + h * 0.55;
      color += h * 0.07;
      color = max(color, 0.0);
      gl_FragColor = vec4(color * color, 1.0);
    }`)

  constructor() {
    super()
    this.relief.uniforms.scene = { value: null }
  }

  override setSize(w: number, h: number) {
    this.full.set(w, h)
    this.c.setSize(w >> 1, h >> 1)
    // Die Strichrichtung ist ohnehin weichgezeichnet
    for (const target of [this.a, this.b]) target.setSize(w >> 2, h >> 2)
    this.smear.uniforms.scale.value = this.relief.uniforms.scale.value = h / 1100
  }

  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, map: THREE.Texture, px: number, py: number, to: THREE.WebGLRenderTarget | null) {
    m.uniforms.map.value = map
    m.uniforms.pixel.value.set(px, py)
    this.quad.material = m
    r.setRenderTarget(to)
    this.quad.render(r)
  }

  override render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const { x, y } = this.full
    this.draw(r, this.tensor, read.texture, 2 / x, 2 / y, this.a)
    this.draw(r, this.blur, this.a.texture, 4 / x, 0, this.b)
    this.draw(r, this.blur, this.b.texture, 0, 4 / y, this.a)
    this.smear.uniforms.tensor.value = this.relief.uniforms.tensor.value = this.a.texture
    this.draw(r, this.smear, read.texture, 2 / x, 2 / y, this.c)
    this.relief.uniforms.scene.value = read.texture
    this.draw(r, this.relief, this.c.texture, 1 / x, 1 / y, this.renderToScreen ? null : write)
  }

  override dispose() {
    for (const target of [this.a, this.b, this.c]) target.dispose()
    for (const m of [this.tensor, this.blur, this.smear, this.relief]) m.dispose()
    this.quad.dispose()
  }
}

function make(fragmentShader: string) {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: VERT,
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map, tensor; uniform vec2 pixel; uniform float scale;' + fragmentShader,
    uniforms: { map: { value: null }, tensor: { value: null }, pixel: { value: new THREE.Vector2() }, scale: { value: 1 } },
  })
}
