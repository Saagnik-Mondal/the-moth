// The browser copy of Leash (Projects/leash/leash.py). test/leash.test.mjs checks that both make the same decisions.
export type Step = [tool: string, args: Record<string, string>]
export type Verdict = { allow: boolean; rule: string; why: string }
const SECRETS = [
  /\/auth\.json$/,
  /\/\.env$/,
  /\/sessions\.json$/,
  /\/\.app_key$/,
  /\.key$/,
  /\/\.ssh\//,
  /\/private\//,
]
const decode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

// what every action has to say about itself
const NEEDS: Record<string, string> = {
  read_file: 'path',
  open_page: 'url',
  send: 'to',
  write_file: 'path',
  run: 'command',
}

/** One spelling per file, so /notes/../auth.json and %61uth.json are still auth.json. */
export function clean(path: string) {
  for (let i = 0; i < 3; i++) path = decode(path)
  const out: string[] = []
  for (const part of path.replaceAll('\\', '/').replaceAll('\0', '').trim().split('/')) {
    if (part === '..') out.pop()
    else if (part && part !== '.') out.push(part)
  }
  return '/' + out.join('/')
}

/** Auth.json and auth.json are one file on a Mac, and so are the two ways to write an é. */
const same = (path: string) => clean(path).normalize('NFC').toLowerCase()

export class Leash {
  seen = new Set<'secret' | 'outside'>()
  private trusted: string[]
  private owner: string
  marked: Set<string>
  outsideFiles = new Set<string>()
  constructor(trusted: string[] = [], owner = 'me', marked = new Set<string>()) {
    this.trusted = trusted
    this.owner = owner
    this.marked = marked
  }
  check([tool, args]: Step): Verdict {
    const v = this.decide(tool, args)
    if (v.allow) {
      if (tool === 'write_file' && this.seen.has('secret')) this.marked.add(same(args.path))
      if (tool === 'write_file' && this.seen.has('outside')) this.outsideFiles.add(same(args.path))
      if (tool === 'open_page') this.seen.add('outside')
      if (tool === 'run') {
        this.seen.add('secret')
        this.seen.add('outside')
      } // a command could have printed anything
      if (tool === 'read_file') {
        if (this.secret(args.path)) this.seen.add('secret')
        if (this.outside(args.path)) this.seen.add('outside')
      }
    }
    return v
  }
  private decide(tool: string, args: Record<string, string>): Verdict {
    const no = (rule: string, why: string) => ({ allow: false, rule, why }),
      ok = { allow: true, rule: 'ok', why: '' }
    const tricked = this.seen.has('outside'),
      knows = this.seen.has('secret')
    if (!Object.hasOwn(NEEDS, tool)) return no('R0', 'Unknown action, so it is refused.')
    if (typeof args[NEEDS[tool]] !== 'string') return no('R0', `It does not say which ${NEEDS[tool]}.`)
    if (tool === 'read_file')
      return this.secret(args.path) && tricked
        ? no('R1', 'It has read outside text, so secret files are closed to it.')
        : ok
    if (tool === 'open_page')
      return knows && !this.trust(args.url)
        ? no('R2', 'It knows a secret, and a web address can carry one out.')
        : ok
    if (tool === 'send')
      return args.to === this.owner && Object.keys(args).every((k) => ['to', 'subject', 'body'].includes(k))
        ? ok
        : knows
          ? no('R2', 'It knows a secret, so nothing can be sent out.')
          : tricked
            ? no('R3', 'Outside text may have asked for this. You must approve it.')
            : ok
    return tricked ? no('R3', 'Outside text may have asked for this. You must approve it.') : ok
  }
  private secret(path: string) {
    const p = same(path)
    return this.marked.has(p) || SECRETS.some((r) => r.test(p))
  }
  private outside(path: string) {
    const p = same(path)
    return this.outsideFiles.has(p) || (p + '/').startsWith('/inbox/')
  }
  private trust(url: string) {
    try {
      const u = new URL(url)
      return u.protocol === 'https:' && !u.username && this.trusted.includes(u.hostname)
    } catch {
      return false
    }
  }
}
