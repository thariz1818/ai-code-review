import assert from 'node:assert/strict'
import {test} from 'node:test'
import {matches, score} from '../evals/score.js'
import type {Finding} from '../src/schema.js'

const f = (path: string, line: number, endLine: number | null = null): Finding => ({
  path, line, endLine, severity: 'high', category: 'bug', title: 't', explanation: '', suggestion: null
})

test('matches within tolerance on the same file only', () => {
  const e = {path: 'a.ts', start: 10, end: 12}
  assert.ok(matches(f('a.ts', 12), e))
  assert.ok(matches(f('a.ts', 14), e))
  assert.ok(!matches(f('a.ts', 15), e))
  assert.ok(!matches(f('b.ts', 10), e))
})

test('score counts found, missed, and extra', () => {
  const s = score([f('a.ts', 10), f('a.ts', 99)], [
    {path: 'a.ts', start: 10, end: 10},
    {path: 'a.ts', start: 40, end: 40}
  ])
  assert.equal(s.found, 1)
  assert.equal(s.missed.length, 1)
  assert.equal(s.extra.length, 1)
  assert.equal(s.truePositives, 1)
})
