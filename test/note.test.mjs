import test from 'node:test'
import assert from 'node:assert/strict'
import { Writer, facts, may, usable, write, SHAPES, TURNS } from '../src/note.ts'
import { ready } from '../src/brain.ts'
const f = { shape: 'round', turns: 'clockwise', rounds: '4', met: '2027-01-01' }
test('the form accepts good notes and nothing else', () => {
  for (const shape of SHAPES)
    for (const turns of TURNS)
      for (const rounds of ['1', '9', '12', '99']) assert.ok(usable(write({ ...f, shape, turns, rounds })))
  for (const bad of [
    { shape: 'square' },
    { turns: 'left' },
    { rounds: '0' },
    { rounds: '100' },
    { met: '2027-06-31' },
    { met: '2027-02-29' },
    { met: '1999-01-01' },
  ])
    assert.ok(!usable(write({ ...f, ...bad })), JSON.stringify(bad))
  assert.ok(usable(write({ ...f, met: '2028-02-29' })))
  let n = 0
  for (
    let d = new Date(Date.UTC(2000, 0, 1));
    d < new Date(Date.UTC(2100, 0, 1));
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    assert.ok(usable(write({ ...f, met: d.toISOString().slice(0, 10) })))
    n++
  }
  assert.equal(n, 36525)
})
test('strict never breaks the form, free does, and JSON.parse agrees', () => {
  const w = new Writer()
  let free = 0,
    strict = 0,
    right = 0
  for (let i = 0; i < 2000; i++) {
    const a = w.note(f, false),
      b = w.note(f, true)
    if (a.usable) {
      free++
      JSON.parse(a.text)
    }
    if (b.usable) strict++
    if (b.text === write(f)) right++
    assert.deepEqual(Object.keys(JSON.parse(b.text)), ['shape', 'turns', 'rounds', 'met'])
  }
  console.log('usable of 2000: free', free, 'strict', strict, '| strict and every field right', right)
  assert.equal(strict, 2000)
  assert.ok(free > 600 && free < 1900)
})
test('what it says about a drawing is measured', () => {
  const go = (g) => ready(Array.from({ length: 220 }, (_, i) => g((i / 62) * 6.2832))),
    say = (p) => {
      const r = facts(p, 3)
      return r.shape + ', ' + r.turns
    }
  assert.equal(say(go((t) => [0.5 * Math.cos(t), 0.5 * Math.sin(t)])), 'round, anticlockwise')
  assert.equal(say(go((t) => [0.4 * Math.cos(-t), 0.6 * Math.sin(-t)])), 'round, clockwise')
  assert.equal(say(go((t) => [0.5 * Math.sin(t), 0.3 * Math.sin(2 * t)])), 'crossed, both ways')
  const tri = [
    [-0.5, -0.4],
    [0, 0.5],
    [0.5, -0.4],
  ]
  assert.equal(
    say(
      go((t) => {
        const u = ((t / 6.2832) % 1) * 3,
          i = Math.floor(u),
          k = u - i,
          a = tri[i],
          b = tri[(i + 1) % 3]
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
      }),
    ),
    'pointed, clockwise',
  )
})
test('the same try with the rule on is the same note until the first letter that breaks it', () => {
  const w = new Writer()
  let seen = 0
  for (let seed = 1; seed < 800; seed++) {
    const a = w.note(f, false, seed),
      b = w.note(f, true, seed)
    if (a.usable) {
      assert.equal(b.text, a.text)
      continue
    }
    seen++
    const k = b.steps.findIndex((s) => s.wanted !== s.wrote)
    assert.ok(k >= 0)
    assert.equal(a.text.slice(0, k), b.text.slice(0, k))
    assert.equal(may(a.text.slice(0, k + 1)) === null || a.text.length === k, true)
    assert.ok(b.usable)
  }
  assert.ok(seen > 100)
})
