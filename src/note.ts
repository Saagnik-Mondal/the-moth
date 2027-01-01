// Strict JSON, small enough to run in the page. A tiny letter-guesser writes a note about the visitor.
// Free: it may write any letter it likes. Strict: a letter that would break the form is never allowed.
import type { P } from './brain.ts'
import { lap } from './brain.ts'
export type Facts = { shape: string; turns: string; rounds: string; met: string }
export const SHAPES = ['round', 'pointed', 'crossed'],
  TURNS = ['clockwise', 'anticlockwise', 'both ways']

/** What can be measured from the drawing itself. */
export function facts(path: P[], rounds: number, day = new Date()): Facts {
  const n = lap(path, 40, Math.min(84, path.length * 0.6)),
    q = path.slice(-n)
  let area = 0,
    cross = 0,
    sharp = 0
  const side = (a: P, b: P, c: P) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (let i = 0; i < n; i++) {
    const a = q[i],
      b = q[(i + 1) % n]
    area += a[0] * b[1] - b[0] * a[1]
    for (let j = i + 5; j < n - 1 && j - i < n - 5; j++) {
      const c = q[j],
        d = q[j + 1]
      if (i + 1 < n && side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) cross++
    }
    const u = q[(i - 3 + n) % n],
      v = q[(i + 3) % n],
      t = Math.atan2(v[1] - a[1], v[0] - a[0]) - Math.atan2(a[1] - u[1], a[0] - u[0])
    if (Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 1.15) sharp++
  }
  const p = (x: number) => String(x).padStart(2, '0')
  return {
    shape: cross ? 'crossed' : sharp > 1 ? 'pointed' : 'round',
    turns: cross ? 'both ways' : area < 0 ? 'clockwise' : 'anticlockwise',
    rounds: String(Math.min(99, Math.max(1, Math.round(rounds)))),
    met: `${day.getFullYear()}-${p(day.getMonth() + 1)}-${p(day.getDate())}`,
  }
}
const KEYS = ['shape', 'turns', 'rounds', 'met'] as const
export const write = (f: Record<string, string>) =>
  `{\n  "shape": "${f.shape}",\n  "turns": "${f.turns}",\n  "rounds": ${f.rounds},\n  "met": "${f.met}"\n}`

// ---- the form: which letters may come next? ----
const days = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const dateOk = (s: string) => {
  // can this beginning still become a real date from 2000 to 2099?
  if (!/^(2(0(\d(\d(-([01](\d(-([0-3]\d?)?)?)?)?)?)?)?)?)?$/.test(s)) return false
  const m = s.slice(5, 7),
    d = s.slice(8)
  if (m.length === 2 && (+m < 1 || +m > 12)) return false
  if (!d) return true
  const last = days(+s.slice(0, 4), +m)
  return d.length === 1 ? +d * 10 <= last : +d >= 1 && +d <= last
}
const PARTS: (string | { one: string[] } | 'int' | 'date')[] = [
  '{\n  "shape": "',
  { one: SHAPES },
  '",\n  "turns": "',
  { one: TURNS },
  '",\n  "rounds": ',
  'int',
  ',\n  "met": "',
  'date',
  '"\n}',
]
/** The letters that may follow. Empty when the note is finished, null when it is already broken. */
export function may(text: string): string[] | null {
  let at = 0
  for (let i = 0; i < PARTS.length; i++) {
    const p = PARTS[i],
      rest = text.slice(at),
      then = PARTS[i + 1] as string
    if (p === 'int') {
      const m = rest.match(/^[1-9]\d?/)
      if (!rest) return [...'123456789']
      if (!m) return null
      at += m[0].length
      if (at === text.length) return m[0].length < 2 ? [...'0123456789', then[0]] : [then[0]]
    } else if (p === 'date') {
      const v = rest.slice(0, 10)
      if (!dateOk(v)) return null
      if (v.length < 10) return [...'0123456789-'].filter((c) => dateOk(v + c))
      at += 10
    } else if (typeof p === 'string') {
      if (rest.length < p.length) return p.startsWith(rest) ? [p[rest.length]] : null
      if (!rest.startsWith(p)) return null
      at += p.length
    } else {
      const full = p.one.find((o) => rest.startsWith(o + '"')) ?? p.one.find((o) => o === rest)
      if (full && rest.length > full.length) {
        at += full.length
        continue
      }
      const fit = p.one.filter((o) => o.startsWith(rest))
      if (!fit.length) return null
      return [...new Set(fit.map((o) => o[rest.length] ?? '"'))]
    }
  }
  return at === text.length ? [] : null
}
export const usable = (text: string) => may(text)?.length === 0

// ---- the writer: it only knows which letter often follows the last few ----
const rng = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export class Writer {
  private seen = new Map<string, Map<string, number>>()
  readonly read = 400
  private back = 7
  constructor() {
    // it has read 400 short notes. Some are sloppy, the way people really write
    const r = rng(2027),
      pick = <X>(l: X[]) => l[Math.floor(r() * l.length)],
      p = (x: number) => String(x).padStart(2, '0')
    for (let i = 0; i < this.read; i++) {
      const f: Record<string, string> = {
        shape: pick(SHAPES),
        turns: pick(TURNS),
        rounds: String(1 + Math.floor(r() * 12)),
        met: `20${p(20 + Math.floor(r() * 9))}-${p(1 + Math.floor(r() * 12))}-${p(1 + Math.floor(r() * 28))}`,
      }
      let t = write(f)
      const x = r()
      if (x < 0.07)
        t = t.replace(/"rounds": \d+/, `"rounds": ${pick(['three', 'about 4', 'a few', '"many"'])}`)
      else if (x < 0.13)
        t = t.replace(/"met": "[^"]+"/, `"met": "${pick(['today', 'last night', '1 January', 'yesterday'])}"`)
      else if (x < 0.18)
        t = t.replace(/"shape": "\w+"/, `"shape": "${pick(['a bit round', 'like a star', 'round I think'])}"`)
      else if (x < 0.22) t = t.replace(/",\n/, '"\n')
      else if (x < 0.25) t = 'Here is the note:\n' + t
      t = '^' + t + '$'
      for (let k = 1; k < t.length; k++)
        for (let b = 1; b <= this.back; b++) {
          if (k - b < 0) break
          const c = t.slice(k - b, k),
            m = this.seen.get(c) ?? new Map()
          m.set(t[k], (m.get(t[k]) ?? 0) + 1)
          this.seen.set(c, m)
        }
    }
  }
  /** How much it wants each letter next. */
  wants(text: string, f: Facts) {
    const t = '^' + text,
      out = new Map<string, number>()
    let w = 1
    for (let b = Math.min(this.back, t.length); b > 0; b--) {
      const m = this.seen.get(t.slice(-b))
      if (!m) continue
      let n = 0
      m.forEach((v) => (n += v))
      m.forEach((v, c) => out.set(c, (out.get(c) ?? 0) + (w * v) / n))
      w *= 0.002
    }
    // it can look at what it measured, and leans towards it
    const m = text.match(/"(?:(shape|turns|met)": "|(rounds)": )([^",\n]*)$/)
    if (m) {
      const v = f[(m[1] ?? m[2]) as (typeof KEYS)[number]] + (m[2] ? ',' : '"')
      if (v.startsWith(m[3])) {
        const c = v[m[3].length]
        if (c) out.set(c, (out.get(c) ?? 0) + 40)
      }
    }
    return out
  }
  /** Writes one note. Every step says which letter it wanted and which one was written. The same seed is the same luck, free or strict. */
  note(f: Facts, strict: boolean, seed = Math.floor(Math.random() * 2 ** 31)) {
    let text = ''
    const rand = () => rng(seed + text.length * 7919)(),
      again = () => rng(seed + text.length * 7919 + 104729)()
    const steps: { wanted: string; wrote: string }[] = []
    const draw = (m: Map<string, number>, rand: () => number) => {
      let n = 0
      m.forEach((v) => (n += v))
      let x = rand() * n
      for (const [c, v] of m) if ((x -= v) <= 0) return c
      return [...m.keys()][0]
    }
    while (text.length < 170) {
      const ok = strict ? may(text)! : null
      if (ok && !ok.length) break
      const all = this.wants(text, f)
      if (!all.size && !ok) break
      const wanted = all.size ? draw(all, rand) : ok![0]
      let wrote = wanted
      if (ok && !ok.includes(wanted)) {
        const left = new Map([...all].filter(([c]) => ok.includes(c)))
        wrote = left.size ? draw(left, again) : ok[Math.floor(again() * ok.length)]
      }
      if (wrote === '$') break
      steps.push({ wanted, wrote })
      text += wrote
    }
    return { text, steps, seed, usable: usable(text) }
  }
}
