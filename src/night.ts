// The night: a hanging sheet, one lamp, one moth, and the lines they leave.
import * as T from 'three'
import { FILM } from './film.glsl.ts'
import { Moth } from './moth.ts'
import type { P } from './brain.ts'

const sheetF = /* glsl */ `
varying vec3 vW; uniform vec3 uLamp; uniform vec3 uLamp2; uniform float uOn, uOn2, uMoon, uName, uTime, uBlur, uPow; uniform vec2 uArea; uniform sampler2D uMix, uCast;
${FILM}
vec2 tile(vec2 p) { return p / 3.7 + .5; }
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }
void main() {
  vec2 p = vW.xy, u = tile(p); vec4 m = texture2D(uMix, u); vec2 s = m.rg * vec2(mod(floor(u.x), 2.) > .5 ? -1. : 1., mod(floor(u.y), 2.) > .5 ? -1. : 1.); float h = m.b;
  vec3 n = normalize(vec3(-s, 1.)), P = vec3(p, h), v = uLamp - P; float d = length(v); vec3 l = v / d; 
  // folds throw their own shadows
  float dark = 0.; float j = rnd(gl_FragCoord.xy + fract(uTime)) ; if (uOn > .01) for (int i = 0; i < 14; i++) { float t = (float(i) + .35 + j) / 14.; t *= t; float over2 = texture2D(uMix, tile(p + v.xy * t * .8)).b - (h + v.z * t * .8); dark = max(dark, over2 / (.010 + t * .085)); }
  float lit = max(dot(n, l), 0.) * (1. - clamp(dark, 0., 1.) * .93);
  float ao = m.a; lit *= ao;
  // the moth's shadow, sharper the closer it is to the cloth
  float g = 0.; float an = j * 6.2832; if (uOn > .01) for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.), t = float(i) * 2.39996 + an; g += texture2D(uCast, ((p + vec2(cos(t), sin(t)) * r * uBlur) / uArea) * .5 + .5).r; } lit *= 1. - g / 12. * .95;
  vec3 cloth = mix(vec3(.86, .84, .80), vec3(.72, .69, .65), noise(p * 2.3) * .5 + noise(p * 31.) * .18);
  vec3 o = cloth * vec3(1., .79, .56) * uOn * uPow / (d * d + .05 + .10 * uName) * (lit * 1.18 + .04);
  o += cloth * vec3(.24, .40, .74) * uMoon * (.10 + 1.5 * pow(max(dot(n, normalize(vec3(-.75, .6, .42))), 0.), 1.7)) * (1.25 - .95 * smoothstep(.3, 1.9, length(p - vec2(-.35, .35)))) * (1. - g / 12. * .25) * ao;
  if (uOn2 > .01) { // a stranger's light: colder, with folds in shadow
    vec3 w = uLamp2 - P; float e = length(w), hide = 0.; for (int i = 0; i < 7; i++) { float t = (float(i) + .35 + j) / 7.; t *= t; hide = max(hide, (texture2D(uMix, tile(p + w.xy * t * .8)).b - (h + w.z * t * .8)) / (.010 + t * .085)); }
    o += cloth * vec3(.42, 1., .80) * uOn2 * .15 / (e * e + .05) * (max(dot(n, w / e), 0.) * (1. - clamp(hide, 0., 1.) * .9) * ao * 1.15 + .03); }
  gl_FragColor = vec4(o, 1.);
}`
// the two cloths blended into one map: slopes, height, and how deep each hollow is
const mixF = /* glsl */ `
varying vec2 vU; uniform sampler2D uA, uB; uniform float uName; vec2 open2(vec2 e) { e = e * 2. - 1.; return sign(e) * e * e * 2.5; }
void main() { vec3 a = texture2D(uA, vU).rgb, b = texture2D(uB, vU).rgb; float k = mix(.62, .16, uName), n = uName * 1.15; gl_FragColor = vec4(open2(a.rg) * n + open2(b.rg) * k, a.b * HA * n + b.b * HB * k, clamp(1. + (a.b - textureLod(uA, vU, 5.2).b) * uName * 2.6, .22, 1.18)); }`
// the thread itself, drawn at full sharpness over the finished light
const clothF = /* glsl */ `
varying vec3 vW; uniform sampler2D uLight, uNoise; uniform vec2 uView; uniform vec3 uLamp; uniform float uOn, uTime; 
${FILM}
void main() {
  vec3 o = texture2D(uLight, gl_FragCoord.xy / uView).rgb; vec2 p = vW.xy; vec4 big = texture2D(uNoise, p * .35); float px = fwidth(p.x) * 205., keep = 1. - smoothstep(.19, .34, px);
  vec2 q = p * 205. + vec2(texture2D(uNoise, vec2(p.y * .22, .1)).r, texture2D(uNoise, vec2(.3, p.x * .22)).g) * 1.6, id = floor(q), f = fract(q) - .5; float over = mod(id.x + id.y, 2.), slub = .55 + .9 * mix(texture2D(uNoise, vec2(id.x * .37, p.y * .12)).b, texture2D(uNoise, vec2(p.x * .12, id.y * .37)).r, 1. - over);
  vec2 dir = mix(vec2(-.6, .6), normalize(uLamp.xy - p + 1e-4) * .9, min(uOn, 1.)), s = mix(vec2(f.x * .25, f.y), vec2(f.x, f.y * .25), over); float pit = 1. - keep * .17 * slub * smoothstep(.2, .5, max(abs(f.x), abs(f.y)));
  o *= pit * (1. - keep * dot(s, dir) * -.26 * slub) * (.93 + .14 * big.g); o *= 1. + .05 * (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5); gl_FragColor = vec4(film(o), 1.);
}`
const lineV = `attribute float side, age; varying float vS, vA; void main() { vS = side; vA = age; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
const lineF = `varying float vS, vA; uniform vec3 uTint; void main() { float c = exp(-vS * vS * 26.), h = exp(-vS * vS * 4.5) * .30; gl_FragColor = vec4(uTint * (c + h) * vA, 1.); }`

/** A soft line of light left on the cloth. */
export class Line {
  pts: { x: number; y: number; t: number }[] = []
  life = 9
  power = 1
  mesh: T.Mesh
  private g = new T.BufferGeometry()
  private N = 1400
  constructor(
    tint: [number, number, number],
    private wide: number,
  ) {
    const idx: number[] = []
    for (let i = 0; i < this.N - 1; i++)
      idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    this.g.setIndex(idx)
    this.g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.N * 6), 3))
    this.g.setAttribute(
      'side',
      new T.BufferAttribute(
        new Float32Array(this.N * 2).map((_, i) => (i % 2 ? 1 : -1)),
        1,
      ),
    )
    this.g.setAttribute('age', new T.BufferAttribute(new Float32Array(this.N * 2), 1))
    this.mesh = new T.Mesh(
      this.g,
      new T.ShaderMaterial({
        vertexShader: lineV,
        fragmentShader: lineF,
        uniforms: { uTint: { value: new T.Vector3(...tint) } },
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcColorFactor,
        depthTest: false,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }
  add(x: number, y: number, t: number) {
    const l = this.pts.at(-1)
    if (l && Math.hypot(x - l.x, y - l.y) < 0.006) return
    this.pts.push({ x, y, t })
    if (this.pts.length > this.N) this.pts.shift()
  }
  draw(t: number) {
    const p = this.pts,
      pos = this.g.attributes.position as T.BufferAttribute,
      age = this.g.attributes.age as T.BufferAttribute,
      n = p.length
    while (p.length && t - p[0].t > this.life) p.shift()
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 2)],
        b = p[Math.min(p.length - 1, i + 2)],
        dx = b.x - a.x,
        dy = b.y - a.y,
        l = Math.hypot(dx, dy) || 1,
        nx = (-dy / l) * this.wide,
        ny = (dx / l) * this.wide,
        k =
          Math.max(0, 1 - (t - p[i].t) / this.life) ** 0.7 *
          this.power *
          Math.min(1, i / 6, (p.length - 1 - i) / 2 + 0.3)
      pos.setXYZ(i * 2, p[i].x + nx, p[i].y + ny, 0.01)
      pos.setXYZ(i * 2 + 1, p[i].x - nx, p[i].y - ny, 0.01)
      age.setX(i * 2, k)
      age.setX(i * 2 + 1, k)
    }
    pos.needsUpdate = age.needsUpdate = true
    this.g.setDrawRange(0, Math.max(0, p.length - 1) * 6)
    this.mesh.visible = n > 1 && this.power > 0.01
  }
}

/** The note: letters of light on the cloth. Letters that break the form turn red. */
export class Note {
  mesh: T.Mesh
  x = 0
  y = 0.25
  size = 1
  power = 0
  tilt = 0
  private c = document.createElement('canvas')
  private map: T.CanvasTexture
  private dirty = true
  private letters: { c: string; bad: boolean }[] = []
  private ghost = ''
  readonly W = 1.5
  readonly H = 1.0
  private f = 72
  constructor() {
    this.c.width = 1536
    this.c.height = 1024
    this.map = new T.CanvasTexture(this.c)
    this.map.colorSpace = T.NoColorSpace
    this.map.anisotropy = 4
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(this.W, this.H),
      new T.ShaderMaterial({
        vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec2 vU; uniform sampler2D uMap; uniform float uPower; void main() { gl_FragColor = vec4(texture2D(uMap, vU).rgb * uPower, 1.); }`,
        uniforms: { uMap: { value: this.map }, uPower: { value: 0 } },
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcColorFactor,
        depthTest: false,
        depthWrite: false,
      }),
    )
    this.mesh.renderOrder = 1
  }
  show(text: string, badFrom = 1e9, ghost = '') {
    this.letters = [...text].map((c, i) => ({ c, bad: i >= badFrom }))
    this.ghost = ghost
    this.dirty = true
  }
  /** Where on the cloth the next letter goes. */
  pen(): P {
    let col = 0,
      row = 0
    for (const { c } of this.letters)
      if (c === '\n') {
        row++
        col = 0
      } else if (++col >= 34) {
        row++
        col = 0
      }
    return this.spot(col, row)
  }
  private spot(col: number, row: number): P {
    return [
      this.x + ((70 + col * this.f * 0.575) / 1536 - 0.5) * this.W * this.size,
      this.y + (0.5 - (120 + row * this.f * 1.5 - 20) / 1024) * this.H * this.size,
    ]
  }
  draw() {
    this.mesh.visible = this.power > 0.01
    if (!this.mesh.visible) return
    this.mesh.position.set(this.x, this.y, 0.012)
    this.mesh.scale.setScalar(this.size)
    this.mesh.rotation.z = this.tilt
    ;(this.mesh.material as T.ShaderMaterial).uniforms.uPower.value = this.power
    if (!this.dirty) return
    this.dirty = false
    const g = this.c.getContext('2d')!
    g.fillStyle = '#000'
    g.fillRect(0, 0, 1536, 1024)
    g.font = `600 ${this.f}px ui-monospace, Menlo, Consolas, monospace`
    let col = 0,
      row = 0
    const put = (c: string, tint: string, glow: string) => {
      g.shadowColor = glow
      g.shadowBlur = 26
      g.fillStyle = tint
      const x = 70 + col * this.f * 0.575,
        y = 120 + row * this.f * 1.5
      g.fillText(c, x, y)
    }
    for (const { c, bad } of this.letters) {
      if (c === '\n') {
        row++
        col = 0
        continue
      }
      if (c !== ' ') put(c, bad ? '#ff7a5c' : '#dcebff', bad ? '#e02a10' : '#4f86e0')
      if (++col >= 34) {
        row++
        col = 0
      }
    }
    if (this.ghost.trim()) {
      row -= 0.0
      put(this.ghost, '#ff5a3c', '#ff2a10')
    }
    this.map.needsUpdate = true
  }
}

export class Night {
  gl: T.WebGLRenderer
  cam = new T.PerspectiveCamera(30, 1, 0.1, 30)
  scene = new T.Scene()
  cast = new T.Scene()
  moth: Moth
  half: P = [1.5, 1]
  lamp = new T.Vector3(-0.9, 0.55, 0.42)
  on = 0
  moon = 0.05
  name = 1
  yours = new Line([1, 0.56, 0.22], 0.034)
  its = new Line([0.62, 0.8, 1], 0.03)
  tape = new Line([0.95, 0.22, 0.16], 0.024)
  thread = new Line([1, 0.7, 0.36], 0.012)
  note = new Note()
  on2 = 0
  lamp2 = this.u0()
  private rt = new T.WebGLRenderTarget(1024, 1024, { depthBuffer: false })
  private bulb: T.Mesh
  private bulb2: T.Mesh
  private u0() {
    return new T.Vector3(3, 0.4, 0.4)
  }
  private mix = new T.WebGLRenderTarget(1024, 1024, {
    type: T.HalfFloatType,
    depthBuffer: false,
    wrapS: T.MirroredRepeatWrapping,
    wrapT: T.MirroredRepeatWrapping,
  })
  private light = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false })
  private mixer = new T.Scene()
  private lit = new T.Scene()
  private mixed = -1
  ready = false
  sharp = 2
  u = {
    uLamp: { value: this.lamp },
    uCam: { value: this.cam.position },
    uOn: { value: 0 },
    uMoon: { value: 0 },
    uTime: { value: 0 },
    uPow: { value: 0.3 },
    uName: { value: 1 },
    uBlur: { value: 0.01 },
    uArea: { value: new T.Vector2(2, 2) },
    uLamp2: { value: new T.Vector3(3, 0.4, 0.4) },
    uOn2: { value: 0 },
    uView: { value: new T.Vector2(1, 1) },
  }
  constructor(canvas: HTMLCanvasElement, heights: [number, number], onLoad: () => void) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.gl.outputColorSpace = T.LinearSRGBColorSpace
    this.gl.autoClear = false
    this.gl.setClearColor(0x000000, 1)
    const man = new T.LoadingManager(() => {
        this.ready = true
        onLoad()
      }),
      tl = new T.TextureLoader(man),
      skin = (f: string) => {
        const t = tl.load(import.meta.env.BASE_URL + f)
        t.colorSpace = T.NoColorSpace
        t.anisotropy = 8
        return t
      },
      cloth = (f: string) => {
        const t = skin(f)
        t.anisotropy = 1
        return t
      }
    const flat = `varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      big = new T.PlaneGeometry(16, 16),
      defines = { HA: heights[0].toFixed(4), HB: heights[1].toFixed(4) }
    const n = 128,
      grain = new T.DataTexture(new Uint8Array(n * n * 4), n, n)
    let k = 9
    const d = grain.image.data as Uint8Array
    for (let i = 0; i < d.length; i++) {
      k = (k * 16807) % 2147483647
      d[i] = (k >> 8) & 255
    }
    grain.wrapS = grain.wrapT = T.RepeatWrapping
    grain.minFilter = grain.magFilter = T.LinearFilter
    grain.needsUpdate = true
    const quad = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: mixF,
        defines,
        uniforms: { ...this.u, uA: { value: cloth('name.webp') }, uB: { value: cloth('plain.webp') } },
        depthTest: false,
      }),
    )
    quad.frustumCulled = false
    this.mixer.add(quad)
    this.lit.add(
      new T.Mesh(
        big,
        new T.ShaderMaterial({
          vertexShader: flat,
          fragmentShader: sheetF,
          uniforms: { ...this.u, uMix: { value: this.mix.texture }, uCast: { value: this.rt.texture } },
          depthTest: false,
        }),
      ),
    )
    const sheet = new T.Mesh(
      big,
      new T.ShaderMaterial({
        vertexShader: flat,
        fragmentShader: clothF,
        uniforms: { ...this.u, uLight: { value: this.light.texture }, uNoise: { value: grain } },
        depthWrite: false,
      }),
    )
    const glow = (on: string, a: string, b: string, c: string) => {
      const m = new T.Mesh(
        new T.PlaneGeometry(1, 1),
        new T.ShaderMaterial({
          vertexShader: `varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: `varying vec2 vU; uniform float ${on}; void main() { float r = length(vU); float c = exp(-r * r * 1500.), g = exp(-r * 15.) * .75, h = exp(-r * 4.6) * .34 * smoothstep(1., .4, r); gl_FragColor = vec4((vec3(${a}) * c * 1.6 + vec3(${b}) * g + vec3(${c}) * h) * min(${on}, 1.3), 1.); }`,
          uniforms: this.u,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcColorFactor,
          depthWrite: false,
        }),
      )
      m.renderOrder = 3
      m.scale.setScalar(1.5)
      return m
    }
    this.bulb = glow('uOn', '1., .96, .88', '1., .74, .42', '1., .56, .26')
    this.bulb2 = glow('uOn2', '.90, 1., .97', '.40, .95, .78', '.18, .74, .60')
    this.moth = new Moth(this.u, skin)
    this.moth.body.renderOrder = 2
    this.scene.add(
      sheet,
      this.yours.mesh,
      this.tape.mesh,
      this.its.mesh,
      this.note.mesh,
      this.thread.mesh,
      this.moth.body,
      this.bulb,
      this.bulb2,
    )
    this.thread.mesh.renderOrder = 2
    this.cast.add(this.moth.shade)
    this.size()
    addEventListener('resize', () => this.size())
  }
  size() {
    const w = innerWidth,
      h = innerHeight
    this.gl.setPixelRatio(Math.min(devicePixelRatio, this.sharp))
    this.gl.setSize(w, h, false)
    this.gl.getDrawingBufferSize(this.u.uView.value)
    const k = Math.min(1, 1100 / Math.max(w, h))
    this.light.setSize(Math.round(w * k), Math.round(h * k))
    const a = w / h,
      tall = Math.max(1.95, 2.72 / a)
    this.cam.aspect = a
    this.cam.position.set(0, a < 1 ? -0.1 : -0.14, tall / 2 / Math.tan(Math.PI / 12))
    this.cam.updateProjectionMatrix()
    this.cam.updateMatrixWorld()
    this.half = [(tall / 2) * a, tall / 2]
  }
  /** Where on the night a finger or pointer is, at the lamp's height. */
  at(x: number, y: number, z = this.lamp.z): P {
    const v = new T.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
        .unproject(this.cam)
        .sub(this.cam.position),
      k = (z - this.cam.position.z) / v.z
    return [this.cam.position.x + v.x * k, this.cam.position.y + v.y * k]
  }
  draw(t: number, mothZ: number) {
    const u = this.u
    u.uOn.value = this.on
    u.uMoon.value = this.moon
    u.uTime.value = t
    u.uPow.value = 0.3 + 0.1 * this.name
    u.uName.value = this.name
    u.uArea.value.set(this.half[0] * 1.25, this.half[1] * 1.25)
    u.uBlur.value = 0.006 + (0.05 * Math.max(0, mothZ)) / Math.max(0.05, this.lamp.z - mothZ)
    this.bulb.position.copy(this.lamp)
    this.bulb2.position.copy(this.lamp2)
    this.bulb2.visible = this.on2 > 0.005
    u.uOn2.value = this.on2
    u.uLamp2.value.copy(this.lamp2)
    this.tape.draw(t)
    this.thread.draw(t)
    this.note.draw()
    this.yours.draw(t)
    this.its.draw(t)
    this.gl.setRenderTarget(this.rt)
    this.gl.setClearColor(0, 1)
    this.gl.clear()
    if (this.on > 0.01) this.gl.render(this.cast, this.cam)
    if (this.ready && Math.abs(this.mixed - this.name) > 0.0008) {
      this.mixed = this.name
      this.gl.setRenderTarget(this.mix)
      this.gl.render(this.mixer, this.cam)
    }
    this.gl.setRenderTarget(this.light)
    this.gl.render(this.lit, this.cam)
    this.gl.setRenderTarget(null)
    this.gl.clear()
    this.gl.render(this.scene, this.cam)
  }
}
