// The practice room: training runs here, off to the side, so the picture never stutters.
import { Brain, type P } from './brain.ts'
const b = new Brain()
let on = false,
  done = false
const say = (ready: boolean) => postMessage({ ...b.pack(), steps: b.steps, score: b.score, ready })
function round() {
  if (!on) return
  for (let i = 0; i < 50; i++) b.learn()
  if (b.steps >= 300 && b.steps % 150 === 0 && !done) {
    const ok = b.tryout()
    done = (ok && b.steps >= 600) || b.steps >= 5400
    say(done)
    if (done) on = false
  }
  if (on) setTimeout(round)
}
onmessage = (e: MessageEvent<{ path?: P[]; fresh?: boolean }>) => {
  const { path, fresh } = e.data
  if (fresh) {
    b.fresh()
    done = false
  }
  if (path) {
    b.show(path)
    b.score = 9
    done = false
    if (!on) {
      on = true
      round()
    }
  } else on = false
}
