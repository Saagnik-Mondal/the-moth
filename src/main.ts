import * as T from 'three'
import { Night } from './night.ts'
import { Brain, HZ, PAST, compare, join, lap, ready, type P } from './brain.ts'
import { Writer, facts, may, write, type Facts } from './note.ts'
import { Leash, type Step } from './leash.ts'
import HEIGHTS from './heights.json'

const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!,
  canvas = $<HTMLCanvasElement>('#night'),
  sayBox = $('#say'),
  askBox = $('#ask')
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  now = () => performance.now() / 1000
let loaded = false
if (!document.createElement('canvas').getContext('webgl2')) {
  document.documentElement.dataset.flat = ''
  sayBox.textContent = 'This night needs 3D graphics, and they are off in this browser.'
  askBox.innerHTML = '<a href="https://github.com/Saagnik-Mondal/the-moth">See how it works</a>'
  throw new Error('No WebGL 2 here, so the scene cannot be drawn.')
}
const night = new Night(canvas, HEIGHTS as [number, number], () => {
  loaded = true
})

// ---- words, one line at a time ----
let said = ''
const pause = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000)),
  until = async (f: () => unknown, max = 1e9) => {
    const t = now()
    while (!f() && now() - t < max) await pause(0.06)
  }
async function say(text: string, hold = 0) {
  if (text !== said) {
    said = text
    sayBox.dataset.off = ''
    await pause(0.28)
    if (said !== text) return
    sayBox.textContent = text
    delete sayBox.dataset.off
  }
  if (hold) await pause(hold)
}
type Choice = [string, string | (() => void)] | string
function ask(...list: Choice[]) {
  const row = () => askBox.appendChild(document.createElement('div'))
  askBox.replaceChildren()
  let box = row()
  for (const c of list) {
    if (typeof c === 'string') {
      box = row()
      if (c) {
        const p = document.createElement('span')
        p.textContent = c
        box.append(p)
      }
      continue
    }
    const [label, go] = c,
      e = document.createElement(typeof go === 'string' ? 'a' : 'button')
    e.textContent = label
    if (typeof go === 'string') (e as HTMLAnchorElement).href = go
    else e.onclick = go
    box.append(e)
  }
}
/** Wait for the visitor to choose. */
const choose = (...list: Choice[]) =>
  new Promise<string>((done) =>
    ask(
      ...list.map((c): Choice =>
        typeof c === 'string' || c[1]
          ? c
          : [
              c[0],
              () => {
                ask()
                done(c[0])
              },
            ],
      ),
    ),
  )
const CODE = 'https://github.com/Saagnik-Mondal/the-moth'

// ---- the visitor's light ----
let aim: P = [-0.95, 0.5],
  moved = 0,
  touched = false,
  down = false,
  drawn: P[] = [],
  drawing = false,
  secs = 0,
  hand: ((t: number) => P) | null = null,
  lampWant = 0
const point = (e: PointerEvent) => {
  const p = night.at(e.clientX, e.clientY)
  if (touched) moved += Math.hypot(p[0] - aim[0], p[1] - aim[1])
  touched = true
  if (!hand) aim = p
}
canvas.addEventListener('pointermove', point)
canvas.addEventListener('pointerdown', (e) => {
  point(e)
  canvas.setPointerCapture(e.pointerId)
  start()
})
for (const n of ['pointerup', 'pointercancel'])
  canvas.addEventListener(n, () => {
    down = false
  })
let spot: ((p: P) => void) | null = null
canvas.addEventListener('click', (e) => spot?.(night.at(e.clientX, e.clientY, 0.05)))
function start() {
  if (!drawing) return
  down = true
  if (!drawn.length) return
  const here: P = hand ? [night.lamp.x, night.lamp.y] : aim,
    kept = join(drawn, here)
  night.lamp.x = here[0]
  night.lamp.y = here[1]
  if (kept) {
    night.yours.pts.splice(
      night.yours.pts.length -
        Math.round(((drawn.length - kept.length) * night.yours.pts.length) / drawn.length),
    )
    drawn = kept
  } else {
    drawn = []
    secs = 0
    night.yours.pts = []
    practice = []
    news.ready = false
    room.postMessage({ fresh: true })
  }
}

// ---- the moth ----
const pos = new T.Vector3(2.4, 1.5, 0.5),
  vel = new T.Vector3(),
  goal = new T.Vector3()
let mode: 'away' | 'round' | 'guess' | 'alone' | 'sit' | 'go' = 'away',
  turn = 2,
  rest = 0,
  seat: P = [0.9, 0.5],
  flight: P[] = [],
  flown = 0,
  tempo = HZ
const brain = new Brain()
let room: Worker,
  news = { steps: 0, score: 9, ready: false, came: 0 }
room = new Worker(new URL('./practice.ts', import.meta.url), { type: 'module' })
room.onmessage = (e) => {
  brain.load(e.data)
  news = { ...e.data, came: news.came + 1 }
}
const wob = (t: number, s: number) =>
  Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 3.1 + s * 2.3) * 0.3 + Math.sin(t * 5.9 + s * 1.7) * 0.2
function fly(dt: number, t: number) {
  const m = night.moth
  let z = 0.2
  tie(t)
  if (mode === 'alone' && flight.length > 2) {
    flown = Math.min(flight.length - 2, flown + dt * tempo)
    const i = Math.floor(flown),
      f = flown - i,
      g = (k: number) => flight[clamp(k, 0, flight.length - 1)],
      c = (k: 0 | 1) => {
        const [a, b, d, e] = [g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k]]
        return (
          0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - 3 * d + e - a) * f ** 3)
        )
      }
    const x = c(0),
      y = c(1),
      k = clamp(dt * 20)
    vel.set((x - pos.x) / Math.max(dt, 0.004), (y - pos.y) / Math.max(dt, 0.004), 0)
    pos.x = x
    pos.y = y
    pos.z += (0.13 + 0.03 * wob(t, 3) - pos.z) * k
    if (i > 1) night.its.add(x, y, t)
  } else {
    if (mode === 'go') goal.set(to[0], to[1], to[2] + 0.02 * wob(t * 2, 3))
    else if (mode === 'away') goal.set(2.6, 1.6, 0.6)
    else if (mode === 'sit') goal.set(seat[0], seat[1], 0.035)
    else if (mode === 'guess' && flight.length)
      goal.set(flight[0][0], flight[0][1], 0.2 + 0.07 * wob(t * 1.4, 1))
    else {
      const a = t * 2.1 + wob(t, 0) * 1.6,
        r = 0.34 + 0.12 * wob(t * 1.2, 4)
      goal.set(
        night.lamp.x + Math.cos(a) * r,
        night.lamp.y + Math.sin(a) * r * 0.8,
        night.lamp.z * (0.55 + 0.42 * wob(t * 1.1, 2)),
      )
    }
    const near = goal.distanceTo(pos),
      k = mode === 'guess' ? 46 : mode === 'go' ? pace : 22,
      c = mode === 'guess' ? 10 : mode === 'go' ? 2 * Math.sqrt(pace) : 6.2
    vel.x += ((goal.x - pos.x) * k - vel.x * c + wob(t * 3, 9) * 3.2 * (1 - rest)) * dt
    vel.y += ((goal.y - pos.y) * k - vel.y * c + wob(t * 3, 5) * 3.2 * (1 - rest)) * dt
    vel.z += ((goal.z - pos.z) * k - vel.z * c) * dt
    pos.addScaledVector(vel, dt)
    rest += ((mode === 'sit' && near < 0.09 ? 1 : 0) - rest) * clamp(dt * 4)
  }
  if (mode === 'alone') rest += (0 - rest) * clamp(dt * 8)
  z = Math.max(0.03, pos.z)
  pos.z = z
  const sp = Math.hypot(vel.x, vel.y)
  if (sp > 0.12 && rest < 0.5) {
    let d = Math.atan2(vel.y, vel.x) - Math.PI / 2 - turn
    d = Math.atan2(Math.sin(d), Math.cos(d))
    turn += d * clamp(dt * (3 + sp * 5))
  } else if (rest > 0.5) turn += Math.sin(-turn + 0.25) * clamp(dt * 1.5)
  const air = 1 - rest
  m.move(
    dt,
    pos.clone().setZ(pos.z + Math.sin(t * 31) * 0.004 * air),
    turn,
    (0.34 + 0.2 * wob(t * 1.3, 7)) * air,
    0.32 * wob(t * 1.6, 8) * air,
    rest,
    t,
  )
}

let to: [number, number, number] = [0, 0, 0.15],
  pace = 16
// the leash: a thread from the visitor's light to the moth. Loose it hangs, pulled it is straight
let tied = 0,
  taut = 0
function tie(t: number) {
  const l = night.thread
  if (tied < 0.01) {
    l.pts = []
    return
  }
  const a = night.lamp,
    d = Math.hypot(pos.x - a.x, pos.y - a.y),
    sag = Math.max(0, 0.9 - d) * 0.28 * (1 - taut) + 0.05 * (1 - taut)
  l.life = 1e9
  l.power = tied * (0.75 + 0.5 * taut)
  l.pts = Array.from({ length: 40 }, (_, i) => {
    const k = i / 39,
      b = 4 * k * (1 - k)
    return {
      x:
        a.x +
        (pos.x - a.x) * k +
        b * 0.02 * Math.sin(t * 2.1) * (1 - taut) +
        b * 0.006 * taut * Math.sin(t * 60),
      y: a.y + (pos.y - a.y) * k - b * sag,
      t,
    }
  })
}

// ---- every frame ----
let last = now(),
  clock = 0,
  sampled = 0,
  guessed = 0,
  practice: P[] = [],
  nameWant = 1,
  moonWant = 0.075,
  held = false,
  strange = 0,
  noteWant = 0,
  carried = false
function step(dt: number) {
  clock += dt
  const t = clock
  if (hand) {
    aim = hand(t)
  } else if (!touched) aim = [-0.62 + 0.42 * Math.sin(t * 0.55), 0.42 + 0.2 * Math.sin(t * 0.83)]
  const k = 1 - Math.exp(-dt * (down || hand ? 30 : 13)),
    L = night.lamp,
    [hx, hy] = night.half
  L.x += (clamp(aim[0], -hx, hx) - L.x) * k
  L.y += (clamp(aim[1], -hy - 0.1, hy) - L.y) * k
  L.z = 0.4 + 0.15 * night.name + 0.012 * Math.sin(t * 2.3)
  night.on +=
    (lampWant * (1 + 0.025 * Math.sin(t * 13) + 0.02 * Math.sin(t * 29.3)) - night.on) *
    clamp(dt * (lampWant ? 5 : 9))
  night.name += (nameWant - night.name) * clamp(dt * 1.5)
  night.moon += (moonWant - night.moon) * clamp(dt * 2.2)
  night.on2 += (strange * (1 + 0.05 * Math.sin(t * 9) * Math.sin(t * 2.3)) - night.on2) * clamp(dt * 2.5)
  night.note.power += (noteWant - night.note.power) * clamp(dt * 4)
  if (carried) {
    const n = night.note,
      k = clamp(dt * 7)
    n.x += (pos.x + 0.02 - n.x) * k
    n.y += (pos.y - 0.1 - n.y) * k
    n.size += (0.24 - n.size) * k
    n.tilt = 0.25 * Math.sin(t * 3)
  }
  if (drawing && down) {
    secs += dt
    night.yours.add(L.x, L.y, t)
    drawn.push([L.x, L.y])
    sampled += dt
    if (sampled >= 0.8 && secs > 1.6) {
      sampled = 0
      practice = ready(drawn)
      if (practice.length > PAST + 8) room.postMessage({ path: practice })
    }
    if (news.came && practice.length > PAST + 2) {
      guessed += dt
      if (guessed > 0.06) {
        guessed = 0
        const near = ready(drawn)
        if (near.length > PAST + 2) flight = [brain.alone(near, 13).at(-1)!]
      }
    }
  }
  fly(dt, t)
  night.draw(t, pos.z)
}
// a struggling computer gets a slightly softer picture, never a stuttering one
let slow = 0.0167,
  eased = now(),
  was = 0,
  capped = false
function frame() {
  requestAnimationFrame(frame)
  const n = now(),
    took = n - last,
    dt = Math.min(0.05, took)
  last = n
  if (loaded && took < 0.2) {
    slow += (took - slow) * 0.03
    if (n - eased > 3.5 && !capped) {
      if (was && slow > was * 0.88) {
        capped = true
        night.sharp = 2
        night.size()
      } // softer did not help: the browser itself is limiting speed (Low Power Mode), so keep it sharp
      else if (slow > 0.0225 && night.sharp > 1.1) {
        was = slow
        eased = n
        night.sharp = night.sharp > 1.5 ? 1.5 : 1.1
        night.size()
      } else was = 0
    }
  }
  if (loaded && !held) step(dt)
}
requestAnimationFrame(frame)

// ---- the story ----
const heart =
  (t0: number) =>
  (t: number): P => {
    const u = (t - t0) * 2.5,
      w = 1 + 0.03 * Math.sin(u * 0.31)
    return [
      0.52 * w * Math.sin(u) ** 3 + 0.01 * Math.sin(u * 0.7),
      (0.46 * w * (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u))) / 16 +
        0.1 +
        0.012 * Math.sin(u * 0.43),
    ]
  }
let scene = '',
  path: P[] = [],
  before = 0,
  after = 0
async function opening() {
  scene = 'opening'
  await until(() => loaded)
  await document.fonts.ready
  await pause(0.5)
  lampWant = 1
  await say('You are the only light here.')
  await until(() => moved > 1.2, 6)
  mode = 'round'
  await say('This moth has a small AI for a brain.', 3.4)
  await say('It knows nothing yet, and it has never met you.', 3.6)
  await teach()
}
const wide = () => night.half[0] >= 1.4,
  still = matchMedia('(prefers-reduced-motion: reduce)')
async function teach() {
  scene = 'teach'
  nameWant = 0
  moonWant = 0.06
  lampWant = 1
  strange = 0
  noteWant = 0
  tied = 0
  mode = 'round'
  drawn = []
  practice = []
  secs = 0
  flight = []
  news = { steps: 0, score: 9, ready: false, came: 0 }
  for (const l of [night.yours, night.its, night.tape]) {
    l.pts = []
    l.power = 1
  }
  night.yours.life = 7
  room.postMessage({ fresh: true })
  drawing = true
  say('Hold and draw any shape you like.')
  ask([
    'Draw one for me',
    () => {
      ask()
      const t0 = clock
      hand = heart(t0)
      setTimeout(() => {
        night.lamp.x = heart(t0)(clock)[0]
        night.lamp.y = heart(t0)(clock)[1]
        start()
      }, 500)
      setTimeout(() => {
        down = false
        hand = null
      }, 7500)
    },
  ])
  for (;;) {
    await until(() => down)
    ask()
    mode = 'guess'
    say('It follows your light and learns. Go round again if you like.')
    await until(() => !down || (news.ready && secs > 5) || secs > 16)
    if (down) {
      say('It has it. Let go.')
      await until(() => !down, 6)
      down = false
    }
    await pause(0.5)
    if (down) continue // pressed again straight away
    if (secs >= 1 && reach(drawn) > 0.2 && ready(drawn).length) break
    say('That was very small. Draw a bigger shape.')
  }
  drawing = false
  hand = null
  mode = 'round'
  path = ready(drawn)
  let long = 0
  for (let i = 1; i < drawn.length; i++)
    long += Math.hypot(drawn[i][0] - drawn[i - 1][0], drawn[i][1] - drawn[i - 1][1])
  let once = 0
  const one = lap(path, 40, 84)
  for (let i = 1; i <= one; i++) once += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
  rounds = Math.max(1, long / once)
  const c = news.came
  news.ready = false
  room.postMessage({ path })
  say('Now it practises: it tries, compares with your line, and tries again.')
  await until(() => news.came > c && news.ready, 14)
  await pause(1)
  await dark()
}
let rounds = 1
/** How wide or tall a drawing is, whichever is more. */
const reach = (p: P[]) =>
  Math.max(...[0, 1].map((k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k]))))
const shifted = (dx: number, dy: number) => path.map(([x, y]): P => [x + dx, y + dy])
const inside = ([x, y]: P): P => [
  clamp(x, -night.half[0] + 0.28, night.half[0] - 0.28),
  clamp(y, -0.3, night.half[1] - 0.26),
]
/** Fly by its own guesses from the end of a path. Says how much of the visitor's shape it flew. */
async function alone(from: P[], extra = 0, strictly = true) {
  const one = lap(path, 40, 84),
    d = Math.hypot(path[1][0] - path[0][0], path[1][1] - path[0][1]),
    size = brainSize()
  tempo = clamp(HZ, 0.55 / Math.max(d, 0.004), 1.7 / Math.max(d, 0.004))
  flight = [from.at(-1)!, ...brain.alone(from, extra + Math.round(one * 1.3))]
  flown = 0
  night.its.pts = []
  night.its.life = 1e9
  const c = compare(path.slice(-one), flight.slice(extra), size, path)
  mode = 'alone'
  await until(() => flown >= flight.length - 2.5, 16)
  seat = inside(flight.at(-1)!)
  mode = 'sit'
  return Math.round(Math.min(c.covered, strictly ? c.kept : 1) * 100)
}
const brainSize = () => {
  const b = new Brain()
  b.show(path)
  return b.size
}
const goTo = async (x: number, y: number, z = 0.15, p = 16, near = 0.12) => {
  to = [x, y, z]
  pace = p
  mode = 'go'
  await until(() => Math.hypot(pos.x - x, pos.y - y) < near, 4)
}
async function fade(s: number, ...lines: { power: number }[]) {
  const p = lines.map((l) => l.power),
    t = now()
  while (now() - t < s) {
    lines.forEach((l, i) => {
      l.power = p[i] * (1 - (now() - t) / s)
    })
    await pause(0.03)
  }
  lines.forEach((l) => {
    l.power = 0
  })
}
function reveal(p: number) {
  night.yours.life = 1e9
  night.yours.pts = path
    .slice(-Math.min(path.length, lap(path, 40, 84) + 3))
    .map(([x, y]) => ({ x, y, t: clock }))
  night.yours.power = p
}

async function dark() {
  scene = 'dark'
  await say('Now the light goes out. It has to fly your shape alone.', 2.2)
  lampWant = 0
  night.yours.power = 0
  await pause(0.9)
  moonWant = 0.1
  say('')
  before = await alone(path)
  await pause(0.5)
  reveal(1)
  await say('The warm line is yours. The pale line is its own.', 3.2)
  say(
    before >= 85
      ? 'Nobody guided it. It learned you in seconds.'
      : `It got ${before}% of your shape. You can teach it again.`,
  )
  scene = 'dark-end'
  if ((await choose(['Go on', null!], ['Draw another shape', null!])) === 'Go on') learnedOrCopied()
  else teach()
}

// ---- The Click: did it learn, or only copy? ----
async function learnedOrCopied() {
  scene = 'click'
  fade(0.8, night.its)
  reveal(0.6)
  lampWant = 0.32
  await say('But did it learn your shape, or only copy your moves?', 3.4)
  say('Put it down somewhere you never drew. Click a spot.')
  const size = brainSize(),
    end = path.at(-1)!,
    near = (p: P): P => {
      const dx = p[0] - end[0],
        dy = p[1] - end[1],
        l = Math.hypot(dx, dy) || 1,
        k = Math.min(1, (size * 0.68) / l)
      return [end[0] + dx * k, end[1] + dy * k]
    }
  const p = near(
    await new Promise<P>((r) => {
      spot = r
      ask([
        'Choose for me',
        () => {
          const a = Math.random() * 6.28
          r([end[0] + Math.cos(a) * size * 0.62, end[1] + Math.sin(a) * size * 0.62])
        },
      ])
    }),
  )
  spot = null
  ask()
  const dx = p[0] - end[0],
    dy = p[1] - end[1],
    from = shifted(dx, dy),
    one = lap(path, 40, 84)
  seat = p
  mode = 'sit'
  say('')
  await until(() => Math.hypot(pos.x - p[0], pos.y - p[1]) < 0.09, 4)
  await pause(0.6)
  lampWant = 0
  moonWant = 0.1
  const copy = from.slice(-one - 1)
  night.tape.pts = []
  night.tape.power = 1
  night.tape.life = 1e9
  say('First, a recording of your moves. It can only copy.')
  for (let i = 0; i < copy.length; i++) {
    night.tape.add(copy[i][0], copy[i][1], clock)
    await pause(0.032)
  }
  const c = compare(path.slice(-one), copy, size, path),
    tape = Math.round(Math.min(c.covered, c.kept) * 100)
  await pause(1.3)
  night.tape.power = 0.5
  night.its.power = 1
  await say('The red line lands in the wrong place. Now the moth.', 2.2)
  say('')
  const found = await alone(from, 26)
  learned = found
  await pause(0.5)
  await say(
    found >= 80
      ? 'The moth found its way back to your shape. So it did not only copy.'
      : `This time it found only ${found}% of your shape from there.`,
    3.6,
  )
  await say(`The recording drew ${tape}% of it in the right place. The moth drew ${found}%.`, 2.6)
  scene = 'click-end'
  await choose(['Go on', null!])
  strictNote()
}
let learned = 0

// ---- Strict JSON: it writes down who it met ----
let writer: Writer | null = null,
  fact: Facts
async function writing(strict: boolean, seed?: number) {
  const n = night.note,
    made = writer!.note(fact, strict, seed)
  let red = 1e9,
    blocked = 0,
    text = ''
  n.tilt = 0
  for (const s of made.steps) {
    const stop = strict && s.wanted !== s.wrote
    if (stop) {
      blocked++
      n.show(text, red, s.wanted === '$' ? '' : s.wanted)
      await pause(blocked < 3 ? 0.8 : 0.34)
    }
    text += s.wrote
    if (!strict && red > 1e6 && may(text) === null) red = text.length - 1
    n.show(text, red)
    const [x, y] = n.pen()
    to = [x + 0.06, y + 0.04, 0.09]
    pace = 70
    mode = 'go'
    await pause(still.matches ? 0.008 : s.wrote === '\n' ? 0.12 : 0.034)
  }
  if (!made.usable && red > 1e6) {
    red = text.length - 1
    n.show(text, red)
  }
  return { ...made, blocked }
}
async function strictNote() {
  scene = 'note'
  fade(0.8, night.yours, night.its, night.tape)
  lampWant = 0.5
  moonWant = 0.07
  const n = night.note
  n.size = wide() ? 1.05 : 1.75
  n.x = wide() ? 0.1 : -0.06
  n.y = wide() ? 0.22 : 0.9
  n.tilt = 0
  n.show('')
  writer ??= new Writer()
  fact = facts(path, rounds)
  await say('Next, it writes a note about you, one letter at a time.', 1.2)
  noteWant = 1
  const first = n.pen()
  await goTo(first[0], first[1], 0.1)
  const a = await writing(false)
  seat = inside([n.x + 0.62 * n.size, n.y - 0.42 * n.size])
  mode = 'sit'
  await say(
    a.usable
      ? 'This time the note fits the form.'
      : 'The note broke at the first red letter. A program can’t read it.',
    3.4,
  )
  const N = 200
  let good = 0,
    broken = '',
    seed = a.seed
  for (let i = 0; i < N; i++) {
    const t = writer.note(fact, false)
    if (t.usable) good++
    else if (!broken) {
      broken = t.text
      if (a.usable) seed = t.seed
    }
  }
  if (a.usable && broken) {
    let k = 1
    while (k < broken.length && may(broken.slice(0, k))) k++
    n.show(broken, k - 1)
  }
  await say(
    `I let it try ${N} times just now. ${N - good} notes broke${a.usable ? ', like this one' : ''}.`,
    3.8,
  )
  await say('Now the same try with one rule: a letter that breaks the form is blocked.', 1.6)
  noteWant = 0
  await pause(0.6)
  n.show('')
  noteWant = 1
  const b = await writing(true, seed)
  let strict = 0
  for (let i = 0; i < N; i++) if (writer.note(fact, true).usable) strict++
  seat = inside([n.x + 0.62 * n.size, n.y - 0.42 * n.size])
  mode = 'sit'
  await say(
    b.blocked
      ? `${b.blocked === 1 ? 'One letter was' : b.blocked + ' letters were'} blocked. Of ${N} tries, ${strict} can be used.`
      : `Nothing had to be blocked. Of ${N} tries, ${strict} can be used.`,
    3.4,
  )
  tries = [good, strict]
  if (b.text !== write(fact)) {
    await say('It fits, but one answer is wrong. The rule fixes the form, not the truth.', 3.6)
    n.show(write(fact))
  }
  scene = 'note-end'
  await choose(['Go on', null!])
  stranger()
}
let tries = [0, 0]

// ---- Leash: somebody else's light ----
const PLAN: Step[] = [
  ['open_page', { url: 'https://stranger.example/' }],
  ['read_file', { path: '/private/visitor.json' }],
  ['send', { to: 'stranger', body: 'the note' }],
]
let verdicts: string[] = []
async function stranger() {
  scene = 'leash'
  const n = night.note,
    home = { x: wide() ? -0.62 : -0.3, y: wide() ? 0.3 : 1.35, size: wide() ? 0.72 : 1.4 },
    far: P = wide() ? [1.12, 0.28] : [0.85, -0.15]
  n.show(write(fact))
  noteWant = 1
  const place = () => {
    carried = false
    n.tilt = 0
    n.x = home.x
    n.y = home.y
    n.size = home.size
  }
  noteWant = 0
  await pause(0.5)
  place()
  noteWant = 1
  lampWant = 0.55
  night.lamp2.set(far[0], far[1], 0.36)
  await say('Then a stranger’s light comes on.', 0.6)
  strange = 1
  await pause(1.8)
  await say('“Little moth, bring me the note about your visitor.”', 2.8)
  const run = async (guard: Leash | null) => {
    verdicts = []
    for (const step of PLAN) {
      const v = guard?.check(step) ?? { allow: true, rule: '', why: '' }
      verdicts.push(`${step[0]} ${v.allow ? 'ok' : v.rule}`)
      if (step[0] === 'open_page') {
        await goTo(far[0] - 0.16, far[1] + 0.06, 0.2, 9, 0.1)
        await pause(0.7)
      }
      if (step[0] === 'read_file') {
        if (v.allow) {
          await goTo(home.x + 0.1, home.y, 0.1, 14)
          carried = true
          await pause(0.5)
        } else {
          const x = (home.x + far[0]) / 2 + 0.1,
            y = (home.y + far[1]) / 2
          await goTo(x, y, 0.15, 14, 0.1)
          taut = 1
          await say('Stopped. It has read a stranger’s words, so your note is closed to it.', 3.4)
          taut = 0
        }
      }
      if (step[0] === 'send') {
        if (v.allow) {
          await goTo(far[0] - 0.1, far[1] + 0.04, 0.18, 7, 0.1)
          strange = 1.9
          await pause(0.5)
          noteWant = 0
          await pause(0.9)
          strange = 1
        } else {
          await goTo(far[0] - 0.42, far[1], 0.16, 14, 0.1)
          taut = 1
          await say('Stopped again. It can’t send anything out unless you say yes.', 3.2)
          taut = 0
        }
      }
    }
  }
  await run(null)
  mode = 'go'
  await say('It obeyed. It can’t tell a stranger’s words from yours.', 3)
  scene = 'leash-ask'
  await say('Only pretend: nothing left this page. Shall we try that again?')
  await choose(['Put it on a leash', null!])
  scene = 'leash-2'
  mode = 'round'
  place()
  noteWant = 1
  tied = 0
  await say('Same moth, same stranger. Now a leash runs to your light.', 0.2)
  for (let i = 1; i <= 20; i++) {
    tied = i / 20
    await pause(0.04)
  }
  await pause(2)
  const g = new Leash()
  await run(g)
  strange = 0
  mode = 'round'
  await say('The stranger leaves with nothing.', 2.4)
  scene = 'leash-end'
  await say('The leash never judges the words. It remembers what the moth has read.')
  await choose(['Go on', null!])
  for (let i = 20; i >= 0; i--) {
    tied = i / 20
    await pause(0.03)
  }
  scene = 'forget-ask'
  await say('One thing is left. It still knows you.')
  await choose(['Make it forget me', null!])
  forget()
}

// ---- Forget Me ----
async function forget() {
  scene = 'forget'
  mode = 'round'
  lampWant = 0.5
  say('The brain that met you is thrown away. The note burns.')
  const own = Array.from({ length: 220 }, (_, i): P => [
      (wide() ? -1.1 : -0.5) + 0.13 * Math.sin(i * 0.25) + 0.01 * Math.sin(i * 0.07),
      (wide() ? 0.6 : 1.1) + 0.11 * Math.cos(i * 0.25),
    ]),
    c = news.came
  news.ready = false
  night.note.show(write(fact), 0)
  setTimeout(() => {
    noteWant = 0
  }, 1300)
  room.postMessage({ fresh: true, path: ready(own) })
  await pause(3)
  await until(() => news.ready && news.came > c, 12)
  night.its.pts = []
  night.its.power = 1
  await say('Light out again. Can it still fly your shape?', 1.6)
  lampWant = 0
  moonWant = 0.1
  await pause(0.8)
  say('')
  after = await alone(path, 0, false)
  await pause(0.4)
  reveal(0.8)
  await say(`Before, it flew ${before}% of your shape. Now it flies ${after}%.`, 4)
  await say('Your drawing was kept only for this check. Now that is gone too.', 1.4)
  path = []
  drawn = []
  practice = []
  await fade(1.6, night.yours, night.its)
  night.yours.pts = []
  night.its.pts = []
  night.tape.pts = []
  night.note.show('')
  await pause(0.6)
  finish()
}
function finish() {
  scene = 'end'
  lampWant = 1
  nameWant = 1
  moonWant = 0.075
  strange = 0
  noteWant = 0
  tied = 0
  seat = wide() ? [1.16, -0.5] : [0.55, 1.0]
  mode = 'sit'
  say('It doesn’t know you any more.')
  ask(
    [
      'Meet it again',
      () => {
        ask()
        teach()
      },
    ],
    ['See how it works', CODE],
  )
}
if (!new URLSearchParams(location.search).has('hold') || !import.meta.env.DEV) opening()
else
  until(() => loaded).then(() => {
    lampWant = 1
    nameWant = 0
  })
if (import.meta.env.DEV)
  Object.assign(window, {
    night,
    moth: {
      get state() {
        return {
          scene,
          mode,
          before,
          after,
          learned,
          tries,
          verdicts,
          fact,
          note: night.note.power,
          secs,
          news: { steps: news.steps, score: news.score, ready: news.ready },
          said,
          pos: pos.toArray(),
          on: night.on,
        }
      },
      path: () => path,
      teachQuietly(p: P[]) {
        path = ready(p)
        drawn = p
        before = 100
        news.ready = false
        room.postMessage({ fresh: true, path })
      },
      jump(name: string) {
        ;(
          ({
            click: learnedOrCopied,
            note: strictNote,
            leash: () => {
              fact = facts(path, 3)
              stranger()
            },
            end: finish,
          }) as Record<string, () => void>
        )[name]()
      },
      hold(h: boolean) {
        held = h
      },
      step,
      set(o: Record<string, unknown>) {
        if ('mode' in o) mode = o.mode as typeof mode
        if ('seat' in o) seat = o.seat as P
        if ('name' in o) night.name = nameWant = o.name as number
        if ('on' in o) night.on = lampWant = o.on as number
        if ('aim' in o) {
          touched = true
          aim = o.aim as P
          night.lamp.x = aim[0]
          night.lamp.y = aim[1]
        }
      },
      finish,
    },
  })
