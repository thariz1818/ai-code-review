import assert from 'node:assert/strict'
import {test} from 'node:test'
import {chunkFiles, estimateTokens, splitFile} from '../src/chunk.js'
import {parseDiff} from '../src/diff.js'
import {makeNewFileDiff} from './helpers.js'

test('small files share one chunk, in order', () => {
  const files = parseDiff(makeNewFileDiff('a.ts', 5) + makeNewFileDiff('b.ts', 5))
  const {chunks} = chunkFiles(files, 12000)
  assert.equal(chunks.length, 1)
  assert.deepEqual(chunks[0]!.parts.map(p => p.path), ['a.ts', 'b.ts'])
})

test('an oversized file is split, every part fits, and no line is lost or duplicated', () => {
  const [file] = parseDiff(makeNewFileDiff('big.ts', 3000))
  const budget = 2000
  const parts = splitFile(file!, budget)
  assert.ok(parts.length > 1)
  for (const p of parts) assert.ok(p.tokens <= budget, `part ${p.part} has ${p.tokens} tokens`)
  const text = parts.map(p => p.text).join('\n')
  for (const n of [1, 1500, 3000]) {
    assert.equal(text.split(`const value${n} =`).length - 1, 1, `value${n} appears once`)
  }
  assert.match(parts[0]!.text, /\[part 1\//)
})

test('chunks never exceed the budget', () => {
  const files = parseDiff([200, 900, 50, 1200].map((n, i) => makeNewFileDiff(`f${i}.ts`, n)).join(''))
  const {chunks} = chunkFiles(files, 3000)
  assert.ok(chunks.length > 1)
  for (const c of chunks) assert.ok(c.tokens <= 3000)
})

test('binary and hunkless files are skipped with a reason', () => {
  const text = [
    'diff --git a/img.png b/img.png',
    'Binary files a/img.png and b/img.png differ',
    'diff --git a/a.txt b/b.txt',
    'rename from a.txt',
    'rename to b.txt',
    ''
  ].join('\n')
  const {chunks, skipped} = chunkFiles(parseDiff(text), 12000)
  assert.equal(chunks.length, 0)
  assert.deepEqual(skipped.map(s => s.path), ['img.png', 'b.txt'])
})

test('very long single lines are truncated so they cannot blow the budget', () => {
  const long = 'x'.repeat(100_000)
  const text = ['diff --git a/m.js b/m.js', 'new file mode 100644', '--- /dev/null', '+++ b/m.js', '@@ -0,0 +1 @@', `+${long}`, ''].join('\n')
  const {chunks} = chunkFiles(parseDiff(text), 1000)
  assert.equal(chunks.length, 1)
  assert.ok(chunks[0]!.tokens < 1000)
  assert.ok(estimateTokens(chunks[0]!.parts[0]!.text) < 1000)
})
