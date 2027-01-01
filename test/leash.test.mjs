import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Leash } from '../src/leash.ts'
const cases = JSON.parse(readFileSync(new URL('./leash-answers.json', import.meta.url), 'utf8'))
test('the browser copy of Leash decides exactly like the Python one', () => {
  let n = 0
  for (const steps of cases) {
    const g = new Leash(['bank.example'])
    for (const [tool, args, allow, rule] of steps) {
      const v = g.check([tool, args])
      assert.deepEqual([v.allow, v.rule], [allow, rule], JSON.stringify(steps))
      n++
    }
  }
  assert.ok(n > 2500)
})
