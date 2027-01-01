// The moth's brain: a small neural network that learns, in the page, how a visitor moves their light.
// It sees the last 16 places the light was (and where it is now) and learns the next step.
export type P = [number, number]
export const HZ = 25,
  PAST = 16
const PULL = 0.14 // how much of a mistake each step should undo
const IN = PAST * 2 + 2,
  H = 48,
  OUT = 2

export class Brain {
  a = new Float32Array(IN * H)
  ab = new Float32Array(H)
  b = new Float32Array(H * H)
  bb = new Float32Array(H)
  c = new Float32Array(H * OUT)
  cb = new Float32Array(OUT)
  private ws = [this.a, this.ab, this.b, this.bb, this.c, this.cb]
  private gs = this.ws.map((w) => new Float32Array(w.length))
  private ms = this.ws.map((w) => new Float32Array(w.length))
  private vs = this.ws.map((w) => new Float32Array(w.length))
  private x = new Float32Array(IN)
  private h1 = new Float32Array(H)
  private h2 = new Float32Array(H)
  private y = new Float32Array(OUT)
  private d2 = new Float32Array(H)
  private d1 = new Float32Array(H)
  loop = 62
  steps = 0
  seen: P[] = []
  mid: P = [0, 0]
  size = 1
  loss = 1
  rand: () => number
  constructor(rand: () => number = Math.random) {
    this.rand = rand
    this.fresh()
  }
  get numbers() {
    return this.ws.reduce((s, w) => s + w.length, 0)
  }
  private gauss() {
    return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(6.2831853 * this.rand())
  }
  /** Throw the whole brain away and start from random numbers. */
  fresh() {
    this.ws.forEach((w, i) => {
      const s = i % 2 ? 0 : i === 0 ? 1 / Math.sqrt(IN) : i === 2 ? 1 / Math.sqrt(H) : 0.02
      for (let k = 0; k < w.length; k++) w[k] = s * this.gauss()
      this.ms[i].fill(0)
      this.vs[i].fill(0)
    })
    this.steps = 0
    this.loss = 1
    this.score = 9
    this.best = []
    this.book = []
    this.page = 0
    this.seen = []
  }
  /** Give it the path it may learn from, one point every 1/25 second. */
  show(path: P[]) {
    this.seen = path
    this.loop = lap(path, 40, Math.min(84, path.length * 0.6))
    this.steps = Math.min(this.steps, 1200)
    this.best = []
    this.score = 9
    this.book = []
    this.page = 0
    this.weak = []
    let x0 = 9,
      x1 = -9,
      y0 = 9,
      y1 = -9
    for (const [x, y] of path) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    this.mid = [(x0 + x1) / 2, (y0 + y1) / 2]
    this.size = Math.max(0.05, (x1 - x0) / 2, (y1 - y0) / 2)
  }
  private run() {
    const { x, h1, h2, y, a, ab, b, bb, c, cb } = this
    for (let j = 0; j < H; j++) {
      let s = ab[j]
      for (let i = 0; i < IN; i++) s += a[j * IN + i] * x[i]
      h1[j] = Math.tanh(s)
    }
    for (let j = 0; j < H; j++) {
      let s = bb[j]
      for (let i = 0; i < H; i++) s += b[j * H + i] * h1[i]
      h2[j] = Math.tanh(s)
    }
    for (let j = 0; j < OUT; j++) {
      let s = cb[j]
      for (let i = 0; i < H; i++) s += c[j * H + i] * h2[i]
      y[j] = s
    }
  }
  private look(path: P[], t: number, slip: (k: number) => P = () => [0, 0]) {
    const [mx, my] = this.mid,
      z = this.size,
      o = slip(0),
      x = this.x,
      cx = (path[t][0] - mx) / z + o[0],
      cy = (path[t][1] - my) / z + o[1]
    x[0] = cx * 1.5
    x[1] = cy * 1.5
    for (let k = 1; k <= PAST; k++) {
      const q = path[Math.max(0, t - k)],
        e = slip(k)
      x[k * 2] = ((q[0] - mx) / z + e[0] - cx) * 1.5
      x[k * 2 + 1] = ((q[1] - my) / z + e[1] - cy) * 1.5
    }
  }
  // Practice flights: it flies by its own guesses, and at every step your line says what the better step was.
  private book: Float32Array[] = []
  private page = 0
  private weak: number[] = []
  private flights(count: number) {
    const p = this.seen,
      n = p.length,
      z = this.size
    for (let q = 0; q < count; q++) {
      const w = this.weak.length && q % 2 ? this.weak[Math.floor(this.rand() * this.weak.length)] : -1,
        a = w < 0 ? 6.2832 * this.rand() : w * 0.785 + (this.rand() - 0.5) * 0.8,
        far = w < 0 ? (this.rand() < 0.3 ? 0 : this.rand()) : 0.45 + 0.35 * this.rand(),
        ox = Math.cos(a) * far * z,
        oy = Math.sin(a) * far * z
      let t = w < 0 ? PAST + Math.floor(this.rand() * (n - PAST - 2)) : n - 3 - Math.floor(this.rand() * 9)
      const h = p.slice(t - PAST, t + 1).map(([x, y]): P => [x + ox, y + oy])
      for (let i = 0; i < 60; i++) {
        const c = h[h.length - 1]
        if (Math.hypot(c[0] - this.mid[0], c[1] - this.mid[1]) > 3.2 * z) break
        let best = 1e9,
          at = t
        for (let k = Math.max(PAST, t - 1); k <= Math.min(n - 2, t + 4); k++) {
          const d = Math.hypot(p[k][0] - c[0], p[k][1] - c[1]) + Math.abs(k - t - (i ? 1 : 0)) * 0.012 * z
          if (d < best) {
            best = d
            at = k
          }
        }
        t = at
        if (t >= n - 2) {
          const back = t - this.loop
          if (back < PAST) break
          t = back
        }
        const guess = this.next(h),
          row = new Float32Array(IN + 2)
        row.set(this.x)
        row[IN] = ((p[t + 1][0] - p[t][0] + PULL * (p[t][0] - c[0])) / z) * 5
        row[IN + 1] = ((p[t + 1][1] - p[t][1] + PULL * (p[t][1] - c[1])) / z) * 5
        this.book[this.page++ % 3600] = row
        h.push(guess)
        h.shift()
      }
    }
  }
  /** One round of practice on a handful of moments. */
  learn(batch = 28) {
    const n = this.seen.length
    if (n < PAST + 4) return
    if (this.steps >= 120 && this.steps % 60 === 0) this.flights(7)
    const { x, h1, h2, y, b, c, d1, d2, gs } = this
    gs.forEach((g) => g.fill(0))
    let L = 0
    for (let q = 0; q < batch; q++) {
      let tx: number, ty: number
      if (this.book.length > 200 && q % 2) {
        const row = this.book[Math.floor(this.rand() * this.book.length)]
        for (let i = 0; i < IN; i++) x[i] = row[i]
        tx = row[IN]
        ty = row[IN + 1]
      } else {
        // a moment from the drawing, pushed off the line by some amount and already on its way back
        const t = PAST + Math.floor(this.rand() * (n - PAST - 1)),
          a = 6.2832 * this.rand(),
          far = this.rand() ** 1.6,
          sx = Math.cos(a) * far,
          sy = Math.sin(a) * far,
          since = Math.floor(this.rand() * 24),
          jit = 0.012
        this.look(this.seen, t, (k) => {
          const r = (1 - PULL) ** Math.max(0, since - k)
          return [sx * r + jit * (this.rand() - 0.5), sy * r + jit * (this.rand() - 0.5)]
        })
        const r = (1 - PULL) ** since * PULL
        tx = ((this.seen[t + 1][0] - this.seen[t][0]) / this.size - sx * r) * 5
        ty = ((this.seen[t + 1][1] - this.seen[t][1]) / this.size - sy * r) * 5
      }
      this.run()
      const ex = y[0] - tx,
        ey = y[1] - ty
      L += ex * ex + ey * ey
      for (let i = 0; i < H; i++) {
        gs[4][i] += ex * h2[i]
        gs[4][H + i] += ey * h2[i]
        d2[i] = (ex * c[i] + ey * c[H + i]) * (1 - h2[i] * h2[i])
      }
      gs[5][0] += ex
      gs[5][1] += ey
      d1.fill(0)
      for (let j = 0; j < H; j++) {
        const d = d2[j]
        gs[3][j] += d
        for (let i = 0; i < H; i++) {
          gs[2][j * H + i] += d * h1[i]
          d1[i] += d * b[j * H + i]
        }
      }
      for (let j = 0; j < H; j++) {
        const d = d1[j] * (1 - h1[j] * h1[j])
        gs[1][j] += d
        for (let i = 0; i < IN; i++) gs[0][j * IN + i] += d * x[i]
      }
    }
    this.steps++
    const s = this.steps,
      lr = 0.005 * Math.max(0.08, 1 - s / 4200),
      k1 = 1 - 0.9 ** s,
      k2 = 1 - 0.999 ** s
    this.ws.forEach((w, i) => {
      const g = gs[i],
        m = this.ms[i],
        v = this.vs[i]
      for (let k = 0; k < w.length; k++) {
        const e = g[k] / batch
        m[k] = 0.9 * m[k] + 0.1 * e
        v[k] = 0.999 * v[k] + 0.001 * e * e
        w[k] -= (lr * m[k]) / k1 / (Math.sqrt(v[k] / k2) + 1e-7)
      }
    })
    this.loss = this.loss * 0.98 + (0.02 * L) / batch
  }
  /** Where does it think the light goes next, after this path? */
  next(path: P[]): P {
    const t = path.length - 1
    this.look(path, t)
    this.run()
    return [path[t][0] + (this.y[0] / 5) * this.size, path[t][1] + (this.y[1] / 5) * this.size]
  }
  private best: Float32Array[] = []
  score = 9
  /** Try the shape in private. Keep this brain if it is the best so far. True once it can really do it. */
  tryout(): boolean {
    const p = this.seen,
      one = this.loop,
      end = p.slice(-one),
      test = (ox: number, oy: number, skip: number) => {
        const f = this.alone(
          ox || oy ? p.map(([x, y]): P => [x + ox * this.size, y + oy * this.size]) : p,
          skip + Math.round(one * 1.3),
        ).slice(skip)
        return compare(end, f, this.size, p)
      }
    const c = test(0, 0, 0),
      far = [0, 1, 2, 3, 4, 5, 6, 7].map((a) =>
        test(Math.cos(a * 0.785) * (a % 2 ? 0.6 : 0.65), Math.sin(a * 0.785) * (a % 2 ? 0.6 : 0.65), 26),
      ),
      bad = (c: { off: number; covered: number; kept: number }) => c.off + (1 - c.covered) + (1 - c.kept),
      s = bad(c) + far.reduce((a, c) => a + bad(c), 0) / 8
    this.weak = far.flatMap((c, i) => (c.covered > 0.9 && c.kept > 0.9 ? [] : [i]))
    if (s < this.score) {
      this.score = s
      this.best = this.ws.map((w) => w.slice())
    }
    return (
      c.covered > 0.97 &&
      c.kept > 0.97 &&
      c.off < 0.06 &&
      far.filter((c) => c.covered > 0.9 && c.kept > 0.9).length === 8
    )
  }
  /** Go back to the best attempt. */
  settle() {
    this.best.forEach((w, i) => this.ws[i].set(w))
  }
  /** Everything it knows, as plain numbers, to hand from the practice room to the page. */
  pack() {
    return {
      ws: (this.best.length ? this.best : this.ws).map((w) => w.slice()),
      mid: this.mid,
      size: this.size,
    }
  }
  load(k: { ws: Float32Array[]; mid: P; size: number }) {
    k.ws.forEach((w, i) => this.ws[i].set(w))
    this.mid = k.mid
    this.size = k.size
  }
  /** Fly alone: every new place is its own guess. Nobody shows it anything. */
  alone(start: P[], steps: number): P[] {
    const p = start.slice(-PAST - 1)
    const out: P[] = []
    for (let i = 0; i < steps; i++) {
      const q = this.next(p)
      p.push(q)
      p.shift()
      out.push(q)
    }
    return out
  }
}

/** The same path with pauses and rushes evened out: every step has the same length, as if flown at one speed. */
export function even(path: P[], step?: number): P[] {
  const s = path.map((_, i): P => {
    let x = 0,
      y = 0,
      n = 0
    for (let k = Math.max(0, i - 1); k <= Math.min(path.length - 1, i + 1); k++) {
      x += path[k][0]
      y += path[k][1]
      n++
    }
    return [x / n, y / n]
  })
  let len = 0
  for (let i = 1; i < s.length; i++) len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1])
  const d = step ?? len / s.length
  if (!(d > 1e-5)) return [s[0]]
  const out: P[] = [s[0]]
  let [x, y] = s[0]
  for (let i = 1; i < s.length;) {
    const dx = s[i][0] - x,
      dy = s[i][1] - y,
      l = Math.hypot(dx, dy)
    if (l < d) {
      i++
      continue
    }
    x += (dx / l) * d
    y += (dy / l) * d
    out.push([x, y])
  }
  return out
}

/** How many steps one time round the shape takes: the shortest wait after which the path repeats itself. */
export function lap(p: P[], from = 14, to = p.length * 0.6): number {
  const n = p.length,
    d: number[] = []
  for (let g = from; g <= to; g++) {
    let s = 0,
      c = 0
    for (let i = n - 1; i >= g && c < 90; i -= 2, c++)
      s += Math.hypot(p[i][0] - p[i - g][0], p[i][1] - p[i - g][1])
    d.push(s / c)
  }
  // the path must first leave, then come back: otherwise it has been drawn only once
  const high = Math.max(...d),
    away = from > 14 ? 0 : d.findIndex((v) => v > high * 0.5),
    rest = d.slice(away),
    low = Math.min(...rest)
  if (low > high * 0.6) return n
  const i = rest.findIndex(
    (v, k) => v < low + (high - low) * 0.1 && v <= (rest[k - 1] ?? 9) && v <= (rest[k + 1] ?? 9),
  )
  return i < 0 ? n : i + away + from
}

/** Pressed again after letting go: forget the overlap, so the join is not learned as part of the shape. Null if it is a new drawing. */
export function join(old: P[], at: P): P[] | null {
  const n = old.length
  if (n < 8) return null
  let x0 = 9,
    x1 = -9,
    y0 = 9,
    y1 = -9
  for (const [x, y] of old) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const size = Math.max(x1 - x0, y1 - y0) / 2
  let best = 1e9,
    k = n - 1
  for (let i = Math.max(4, Math.floor(n * 0.6)); i < n; i++) {
    const d = Math.hypot(old[i][0] - at[0], old[i][1] - at[1]) + ((n - i) / n) * size * 0.15
    if (d < best) {
      best = d
      k = i
    }
  }
  return best < size * 0.4 ? old.slice(0, k) : null
}
/** A drawing made ready to learn. Fast or slow, one time round becomes 62 steps. Drawn only once, or not closed, it is closed and repeated. */
export function ready(p: P[]): P[] {
  const long = (q: P[]) => {
      let s = 0
      for (let i = 1; i < q.length; i++) s += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])
      return s
    },
    total = long(p)
  if (p.length < 8 || total < 0.05) return []
  const small = even(p, total / 360),
    n = small.length
  if (n < 60) return []
  let x0 = 9,
    x1 = -9,
    y0 = 9,
    y1 = -9
  for (const [x, y] of small) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const size = Math.max(x1 - x0, y1 - y0) / 2
  const one = lap(small)
  let miss = 0,
    c = 0
  for (let i = one; i < n; i++, c++)
    miss += Math.hypot(small[i][0] - small[i - one][0], small[i][1] - small[i - one][1])
  miss /= Math.max(1, c) * size
  if (n / one >= 1.75 && miss < 0.3) return even(small, ((total / n) * one) / 62)
  // once round (or a bit more): cut it where it comes back closest to its start, or join its two ends
  let cut = n - 1,
    near = Math.hypot(small[n - 1][0] - small[0][0], small[n - 1][1] - small[0][1])
  for (let i = Math.floor(n * 0.55); i < n; i++) {
    const d = Math.hypot(small[i][0] - small[0][0], small[i][1] - small[0][1])
    if (d < near * 0.75) {
      near = d
      cut = i
    }
  }
  const once = small.slice(0, cut + 1),
    gap: P = [once[0][0] - once[cut][0], once[0][1] - once[cut][1]],
    shut =
      near < size * 0.45
        ? once.map(([x, y], i): P => {
            const k = Math.max(0, i / cut - 0.6) / 0.4
            return [x + gap[0] * k * k, y + gap[1] * k * k]
          })
        : [
            ...once,
            ...Array.from({ length: 12 }, (_, i): P => [
              once[cut][0] + (gap[0] * (i + 1)) / 13,
              once[cut][1] + (gap[1] * (i + 1)) / 13,
            ]),
          ]
  const round = [...shut, ...shut.slice(1), ...shut.slice(1), ...shut.slice(1, 9)]
  return even(round, long(shut) / 62)
}

/** How much of a drawn shape a flight covered, and how far off it was, as a share of the shape's size. */
export function compare(shape: P[], flight: P[], size: number, lines = shape) {
  const near = (p: P, l: P[]) => Math.min(...l.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))
  return {
    off: flight.reduce((s, p) => s + near(p, lines), 0) / flight.length / size,
    covered: shape.filter((p) => near(p, flight) < size * 0.15).length / shape.length,
    kept: flight.filter((p) => near(p, lines) < size * 0.15).length / flight.length,
  }
}
