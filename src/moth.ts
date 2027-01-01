// The moth: two painted wings a side, and a body made of several thousand separate hairs.
import * as T from 'three'
import { FILM } from './film.glsl.ts'
const LIGHT =
  FILM +
  /* glsl */ `
uniform vec3 uLamp, uLamp2, uCam; uniform float uOn, uOn2, uMoon;
vec3 cold(vec3 p, vec3 n, float wrap) { if (uOn2 < .01) return vec3(0.); vec3 v = uLamp2 - p; float d = length(v); return vec3(.42, 1., .80) * uOn2 * .18 / (d * d + .035) * (abs(dot(n, v / d)) * (1. - wrap) + wrap); }
vec3 lampAt(vec3 p, out vec3 l, out float d) { vec3 v = uLamp - p; d = length(v); l = v / d; return vec3(1., .79, .56) * uOn * .34 / (d * d + .035); }
const vec3 MOON = vec3(.24, .40, .74);`
const CAST = /* glsl */ `
#ifdef SHADOW
  uniform vec3 uLamp; uniform vec2 uArea; varying float vGone;
  vec4 place(vec3 w) { float k = uLamp.z / max(uLamp.z - w.z, .02); vec2 p = uLamp.xy + (w.xy - uLamp.xy) * k; vGone = step(uLamp.z - .03, w.z); return vec4(p / uArea, 0., 1.); }
#else
  vec4 place(vec3 w) { return projectionMatrix * viewMatrix * vec4(w, 1.); }
#endif`
const wingV = /* glsl */ `
varying vec2 vUv; varying vec3 vW; uniform float uFlap, uBend, uSide, uSweep, uSize; uniform vec2 uRoot, uPin;
${CAST}
void main() {
  vUv = uv; vec2 q = vec2(uv.x - uRoot.x, (uv.y - 1. + uRoot.y)) * uSize;
  float s = sin(uSweep), c = cos(uSweep); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  float out1 = max(q.x, 0.), a = uFlap + uBend * out1 * 3.2 - .16 * out1 / uSize; float lift = .05 * uSize * sin(3.1 * uv.x) ;
  vec3 p = vec3(q.x * cos(a), q.y + uBend * q.y * .15, q.x * sin(a) + lift * .6 - q.y * uBend * .35);
  p.xy += uPin; p.x *= uSide; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = place(vW);
}`
const wingF = /* glsl */ `
varying vec2 vUv; varying vec3 vW; uniform sampler2D uSkin, uRelief;
#ifdef SHADOW
  varying float vGone;
  void main() { if (vGone > .01 || texture2D(uSkin, vUv).a < .4) discard; gl_FragColor = vec4(1.); }
#else
${LIGHT}
void main() {
  vec4 t = texture2D(uSkin, vUv); float a = smoothstep(.35, .65, t.a); if (a < .02) discard; vec3 c = pow(t.rgb, vec3(1.9)) * 1.25; vec2 r = texture2D(uRelief, vUv).rg;
  vec3 dx = dFdx(vW), dy = dFdy(vW), n = normalize(cross(dx, dy)); vec3 view = normalize(uCam - vW); if (dot(n, view) < 0.) n = -n;
  float hx = dFdx(r.x), hy = dFdy(r.x); n = normalize(n - (hx * normalize(dx) + hy * normalize(dy)) * .55);
  vec3 l; float d; vec3 e = lampAt(vW, l, d); float f = dot(n, l), front = max(f, 0.), back = max(-f, 0.);
  vec3 h = normalize(l + view); float sheen = pow(max(dot(n, h), 0.), 18.) * .22;
  vec3 o = c * e * (front * .95 + .07) + pow(c, vec3(.62)) * vec3(1., .62, .34) * e * back * (1.15 - .95 * r.y) + e * sheen * front;
  float side = max(dot(n, normalize(vec3(-.55, .8, .5))), 0.); o += pow(c, vec3(.55)) * mix(MOON, vec3(.62), .38) * uMoon * (.8 + 3.4 * side) + MOON * uMoon * 2.2 * pow(1. - abs(dot(n, view)), 3.);
  o += c * cold(vW, n, .1); gl_FragColor = vec4(film(o), a);
}
#endif`
const hairV = /* glsl */ `
attribute vec3 along, tint; attribute float tipK; varying vec3 vW, vT, vC; varying float vK; uniform float uTime;
${CAST}
void main() { vec3 p = position; p += along * 0.; p.xy += tipK * .0016 * sin(uTime * 21. + position.yx * 180.); vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vT = normalize(mat3(modelMatrix) * along); vC = tint; vK = tipK; gl_Position = place(vW); }`
const hairF = /* glsl */ `
varying vec3 vW, vT, vC; varying float vK;
#ifdef SHADOW
  varying float vGone; void main() { if (vGone > .01) discard; gl_FragColor = vec4(1.); }
#else
${LIGHT}
void main() { vec3 l; float d; vec3 e = lampAt(vW, l, d), v = normalize(uCam - vW), t = normalize(vT); float tl = dot(t, l), s = sqrt(max(1. - tl * tl, 0.)), tv = dot(t, v); float sp = pow(max(s * sqrt(max(1. - tv * tv, 0.)) - tl * tv, 0.), 26.);
  vec3 o = vC * e * (s * .62 + .05) * (.25 + .75 * vK) + e * sp * .16 * vK + pow(vC, vec3(.6)) * mix(MOON, vec3(.62), .38) * uMoon * (.4 + 3. * vK); o += vC * cold(vW, t, .45) * (.3 + .7 * vK); gl_FragColor = vec4(film(o), 1.); }
#endif`

function hairs() {
  const pos: number[] = [],
    al: number[] = [],
    col: number[] = [],
    k: number[] = []
  let s = 7
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647,
    g = () => r() + r() + r() - 1.5
  const one = (a: T.Vector3, b: T.Vector3, w: number, c: T.Color, tip = 1) => {
    const d = b.clone().sub(a),
      side = new T.Vector3(g(), g(), g()).cross(d).normalize().multiplyScalar(w)
    for (const [p, t] of [
      [a.clone().add(side), 0],
      [a.clone().sub(side), 0],
      [b, tip],
    ] as [T.Vector3, number][]) {
      pos.push(p.x, p.y, p.z)
      d.clone().normalize().toArray(al, al.length)
      col.push(c.r, c.g, c.b)
      k.push(t)
    }
  }
  const tone = (a: string, b: string) =>
    new T.Color(a).lerp(new T.Color(b), r()).multiplyScalar(0.75 + r() * 0.5)
  // chest, belly with rings, head: hairs grow out and lean back
  const fur = (
    n: number,
    y0: number,
    y1: number,
    rad: (t: number) => number,
    len: number,
    lean: number,
    c: (t: number) => T.Color,
  ) => {
    for (let i = 0; i < n; i++) {
      const t = r(),
        a = r() * 6.2832,
        R = rad(t),
        y = y0 + (y1 - y0) * t,
        p = new T.Vector3(Math.cos(a) * R, y, Math.sin(a) * R * 0.82),
        o = new T.Vector3(
          Math.cos(a) * (1 - lean) + g() * 0.25,
          -lean + g() * 0.25,
          Math.sin(a) * (1 - lean) + g() * 0.25,
        ).normalize()
      one(p, p.clone().addScaledVector(o, len * (0.55 + r() * 0.7)), 0.0011 + r() * 0.0009, c(t))
    }
  }
  fur(
    7000,
    0.045,
    -0.05,
    (t) => 0.034 * Math.sqrt(Math.max(0.05, 1 - (t * 2 - 1) ** 2)) + 0.003,
    0.03,
    0.42,
    () => tone('#8a6a48', '#d3b78e'),
  )
  fur(
    6500,
    -0.035,
    -0.165,
    (t) => 0.03 * (1 - 0.62 * t * t) * (0.93 + 0.07 * Math.sin(t * 40)),
    0.016,
    0.72,
    (t) => ((t * 7) % 1 < 0.28 ? tone('#3b281b', '#5a3c28') : tone('#94714d', '#c9a87c')),
  )
  fur(
    1800,
    0.072,
    0.038,
    (t) => 0.019 * Math.sqrt(Math.max(0.05, 1 - (t * 2 - 1) ** 2)),
    0.016,
    0.2,
    () => tone('#6b4c33', '#b08c62'),
  )
  // feathered antennae
  for (const e of [-1, 1]) {
    const at = (t: number) =>
      new T.Vector3(
        e * (0.01 + 0.085 * t + 0.02 * t * t),
        0.066 + 0.075 * t - 0.035 * t * t,
        0.012 + 0.018 * Math.sin(t * 3),
      )
    for (let i = 0; i < 30; i++) {
      const a = at(i / 30),
        b = at((i + 1) / 30),
        d = b.clone().sub(a).normalize(),
        q = new T.Vector3(-d.y, d.x, 0),
        L = 0.02 * Math.sin(Math.PI * Math.min(1, (i / 30) * 0.92 + 0.12))
      one(a, b.clone().addScaledVector(d, 0.002), 0.0011, new T.Color('#7a5836'), 0.8)
      for (const z of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const f = a.clone().lerp(b, j / 3)
          one(
            f,
            f
              .clone()
              .addScaledVector(q, z * L)
              .addScaledVector(d, L * 0.55),
            0.0006,
            new T.Color('#b08a5c'),
            0.9,
          )
        }
    }
    for (let i = 0; i < 3; i++) {
      const a = new T.Vector3(e * 0.02, 0.03 - i * 0.022, -0.022),
        b = new T.Vector3(e * (0.062 + i * 0.006), 0.052 - i * 0.045, -0.045)
      one(a, b, 0.0022, new T.Color('#4a3423'), 0.7)
    }
  }
  const G = new T.BufferGeometry()
  G.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  G.setAttribute('along', new T.Float32BufferAttribute(al, 3))
  G.setAttribute('tint', new T.Float32BufferAttribute(col, 3))
  G.setAttribute('tipK', new T.Float32BufferAttribute(k, 1))
  return G
}

export class Moth {
  body = new T.Group()
  shade = new T.Group()
  flap = 0
  beat = 1
  private phase = 0
  private wings: T.ShaderMaterial[] = []
  constructor(shared: Record<string, T.IUniform>, load: (f: string) => T.Texture) {
    const both = (geo: T.BufferGeometry, v: string, f: string, u: Record<string, T.IUniform>) => {
      const m = new T.ShaderMaterial({
          vertexShader: v,
          fragmentShader: f,
          uniforms: { ...shared, ...u },
          side: T.DoubleSide,
          alphaToCoverage: f === wingF,
        }),
        s = new T.ShaderMaterial({
          vertexShader: v,
          fragmentShader: f,
          uniforms: { ...shared, ...u },
          side: T.DoubleSide,
          defines: { SHADOW: 1 },
          depthTest: false,
        })
      for (const [p, mat] of [
        [this.body, m],
        [this.shade, s],
      ] as [T.Group, T.ShaderMaterial][]) {
        const x = new T.Mesh(geo, mat)
        x.frustumCulled = false
        p.add(x)
      }
      return m
    }
    const plane = new T.PlaneGeometry(1, 1, 22, 16)
    const skins = ['fore', 'hind'].map((k) => [load(k + '.webp'), load(k + '-b.webp')])
    for (const side of [-1, 1])
      for (const k of [1, 0]) {
        const u = {
          uSkin: { value: skins[k][0] },
          uRelief: { value: skins[k][1] },
          uSide: { value: side },
          uFlap: { value: 0 },
          uBend: { value: 0 },
          uSweep: { value: k ? -0.62 : 0.12 },
          uSize: { value: k ? 0.27 : 0.345 },
          uRoot: { value: k ? new T.Vector2(0.05, 0.22) : new T.Vector2(0.03, 0.3) },
          uPin: { value: k ? new T.Vector2(0.012, -0.012) : new T.Vector2(0.014, 0.022) },
        }
        both(plane, wingV, wingF, u)
        this.wings.push({ uniforms: u } as unknown as T.ShaderMaterial)
      }
    both(hairs(), hairV, hairF, {})
    for (const g of [this.body, this.shade]) g.matrixAutoUpdate = false
  }
  /** rest 0 = flying, 1 = sitting with open wings. */
  move(dt: number, at: T.Vector3, turn: number, tilt: number, roll: number, rest: number, t: number) {
    this.phase += dt * 62 * this.beat * (1 - rest)
    const p = this.phase,
      up = 0.18 + 0.95 * Math.sin(p),
      sit = 0.05 + 0.05 * Math.sin(t * 1.3)
    this.flap = up * (1 - rest) + sit * rest
    this.wings.forEach((w, i) => {
      const hind = i % 2 === 0,
        lag = hind ? -0.55 : 0,
        f = (0.18 + 0.95 * Math.sin(p + lag)) * (hind ? 0.8 : 1)
      w.uniforms.uFlap.value = f * (1 - rest) + (sit + (hind ? -0.02 : 0.03)) * rest
      w.uniforms.uBend.value = -0.55 * Math.cos(p + lag) * (1 - rest)
    })
    const m = new T.Matrix4().compose(
      at,
      new T.Quaternion().setFromEuler(new T.Euler(tilt, roll, turn, 'ZXY')),
      new T.Vector3(1, 1, 1),
    )
    for (const g of [this.body, this.shade]) {
      g.matrix.copy(m)
      g.matrixWorldNeedsUpdate = true
    }
  }
}
