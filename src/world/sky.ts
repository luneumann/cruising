import * as THREE from 'three'
import { brushTexture, STROKES } from './brush'
import type { Mood } from './moods'

/** Himmelskuppel mit Sonne, Sternen und zwei Bergsilhouetten. Folgt der Kamera. */
export function createSky(mood: Mood): { mesh: THREE.Mesh; sunDirection: THREE.Vector3 } {
  const { azimuth, height } = mood.sun
  const sunDirection = new THREE.Vector3(Math.sin(azimuth), height, -Math.cos(azimuth)).normalize()
  const c = (hex: string) => ({ value: new THREE.Color(hex) })
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      top: c(mood.sky.top), mid: c(mood.sky.mid), horizon: c(mood.sky.horizon), fogColor: c(mood.fog.color),
      ridgeFar: c(mood.ridges.far), ridgeNear: c(mood.ridges.near), ridgeHeight: { value: mood.ridges.height },
      sunColor: c(mood.sun.color), sunDir: { value: sunDirection }, glow: { value: mood.sun.glow },
      stars: { value: mood.stars }, brushMap: { value: brushTexture() },
    },
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 dir;
      uniform vec3 top, mid, horizon, fogColor, ridgeFar, ridgeNear, sunColor, sunDir;
      uniform float ridgeHeight, glow, stars;
      ${STROKES}
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Auf ganze Perioden gerundet, damit hinten keine Naht entsteht
      float ridges(float a, float seed) {
        float t = a / 6.28318 + 0.5;
        float n = 0.0, amp = 0.55, count = 13.0;
        for (int k = 0; k < 4; k++) {
          float x = t * count;
          float i = floor(x), f = fract(x);
          n += amp * mix(hash(mod(i, count) + seed), hash(mod(i + 1.0, count) + seed), f);
          amp *= 0.45; count *= 2.0; seed += 17.0;
        }
        return n;
      }
      void main() {
        vec3 d = normalize(dir);
        // Striche hängen an der Himmelsrichtung, nicht am Bildschirm. Ganze Perioden, damit hinten keine Naht entsteht
        float turn = atan(d.x, -d.z);
        vec2 p = vec2(turn * 8.0 / 6.28318, d.y * 1.3);
        p += vec2(0.10 * sin(d.y * 11.0 + turn * 2.0), 0.085 * sin(turn * 5.0) + 0.035 * sin(turn * 13.0 + d.y * 6.0));
        // Ableitung ohne den Sprung von +pi nach -pi
        vec2 dx = dFdx(p), dy = dFdy(p);
        dx.x -= 8.0 * floor(dx.x / 8.0 + 0.5); dy.x -= 8.0 * floor(dy.x / 8.0 + 0.5);
        vec3 stroke = textureGrad(brushMap, p, dx, dy).rgb;
        float tone = stroke.r - 0.5;
        // Jeder Strich greift etwas höher oder tiefer in den Farbverlauf
        float ground = d.y;
        float h = d.y + tone * 0.075 * smoothstep(0.0, 0.12, d.y);
        vec3 color = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        color = mix(color, top, smoothstep(0.14, 0.75, h));
        color *= 1.0 + tone * 0.13;
        float s = max(dot(d, sunDir), 0.0);
        color += sunColor * glow * (pow(s, 7.0) * 0.13 + pow(s, 80.0) * 0.16);
        color = mix(color, sunColor * 1.9 + 0.35, smoothstep(0.9987, 0.9992, s + tone * 0.00025));
        if (stars > 0.0 && h > 0.0) {
          vec2 grid = vec2(atan(d.x, d.z) * 70.0, h * 90.0);
          vec2 cell = floor(grid);
          float r = hash2(cell);
          vec2 p = fract(grid) - 0.5 - (vec2(hash2(cell + 3.1), hash2(cell + 7.7)) - 0.5) * 0.7;
          color += stars * step(0.94, r) * smoothstep(0.09, 0.0, length(p)) * smoothstep(0.02, 0.3, h) * (0.4 + r * 0.6);
          // Polarlicht
          float a = atan(d.x, -d.z);
          float band = 0.34 + 0.06 * sin(a * 3.0) + 0.03 * sin(a * 7.0 + 1.0);
          float veil = smoothstep(band - 0.02, band + 0.02, h) * smoothstep(band + 0.3, band, h);
          color += vec3(0.05, 0.55, 0.62) * veil * (0.35 + 0.25 * sin(a * 23.0) * sin(a * 9.0)) * smoothstep(1.5, 0.3, abs(a));
        }
        h = ground + tone * 0.004;
        float a = turn;
        float far = ridges(a, 3.0) * ridgeHeight;
        float near = ridges(a + 1.7, 41.0) * ridgeHeight * 0.62;
        vec3 farColor = mix(fogColor, ridgeFar, smoothstep(-0.01, ridgeHeight, h));
        vec3 nearColor = mix(fogColor, ridgeNear, smoothstep(-0.01, ridgeHeight * 0.8, h));
        color = mix(color, farColor, smoothstep(far, far - 0.002, h));
        color = mix(color, nearColor, smoothstep(near, near - 0.002, h));
        color = mix(color, fogColor, smoothstep(0.004, -0.02, h));
        gl_FragColor = vec4(color, strokeAlpha(stroke));
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return { mesh, sunDirection }
}

/** Meer für die Küste: ruhige Fläche mit Sonnenstraße. */
export function createSea(mood: Mood, sunDirection: THREE.Vector3): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const c = (hex: string) => ({ value: new THREE.Color(hex) })
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, deep: c('#2d6478'), sky: c(mood.sky.horizon), sun: c(mood.sun.color),
      sunDir: { value: sunDirection }, fogColor: c(mood.fog.color),
      fogNear: { value: mood.fog.near }, fogFar: { value: mood.fog.far * 2.2 }, brushMap: { value: brushTexture() },
    },
    vertexShader: `
      varying vec3 world;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        world = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform float time, fogNear, fogFar;
      uniform vec3 deep, sky, sun, sunDir, fogColor;
      ${STROKES}
      void main() {
        vec2 p = world.xz;
        float dist = distance(cameraPosition, world);
        float calm = 1.0 / (1.0 + dist * 0.004);
        // Striche liegen quer zum Blick wie Wellen und treiben langsam auf die Küste zu
        vec2 q = vec2(p.x + sin(p.y * 0.05) * 3.0, p.y + time * 0.35 + sin(p.x * 0.09 + time * 0.2) * 1.2);
        vec3 stroke = strokes(q, dFdx(q), dFdy(q), dist);
        float tone = stroke.r - 0.5;
        vec3 n = normalize(vec3(
          (sin(p.x * 0.21 + time * 0.9) + sin(p.x * 0.53 - p.y * 0.31 + time * 1.4)) * 0.05 * calm, 1.0,
          (sin(p.y * 0.27 + time * 0.7) + sin(p.y * 0.61 + p.x * 0.23 - time * 1.2)) * 0.05 * calm));
        vec3 view = normalize(cameraPosition - world);
        float fresnel = pow(1.0 - max(dot(n, view), 0.0), 3.0);
        vec3 color = mix(deep, sky, clamp(fresnel * 0.75 + tone * 0.22, 0.0, 1.0));
        float glint = pow(max(dot(reflect(-view, n), sunDir), 0.0), 90.0);
        color += sun * glint * (0.9 + tone * 1.6);
        color *= 1.0 + tone * 0.12;
        color = mix(color, fogColor, smoothstep(fogNear, fogFar, dist));
        gl_FragColor = vec4(color, strokeAlpha(stroke));
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), material)
  mesh.frustumCulled = false
  return mesh
}
