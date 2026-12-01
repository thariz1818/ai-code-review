import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseDiff, visibleNewLines} from '../src/diff.js'
import {caseFiles, readCase} from './helpers.js'

test('parses added lines with correct new-file line numbers', () => {
  const [file] = parseDiff(readCase('sql-injection.diff'))
  assert.equal(file!.path, 'src/users.js')
  const line16 = file!.hunks[0]!.lines.find(l => l.newLine === 16)
  assert.equal(line16?.type, 'add')
  assert.match(line16!.text, /const sql/)
  assert.equal(file!.additions, 5)
  assert.equal(file!.deletions, 0)
})

test('every eval case has hunk headers that match their line counts', () => {
  for (const name of caseFiles()) {
    for (const f of parseDiff(readCase(name))) {
      for (const h of f.hunks) {
        const old = h.lines.filter(l => l.type !== 'add').length
        const nu = h.lines.filter(l => l.type !== 'del').length
        assert.equal(old, h.oldCount, `${name}: old count`)
        assert.equal(nu, h.newCount, `${name}: new count`)
      }
    }
  }
})

test('handles multiple files, new/deleted/renamed/binary', () => {
  const text = [
    'diff --git a/new.txt b/new.txt',
    'new file mode 100644',
    '--- /dev/null',
    '+++ b/new.txt',
    '@@ -0,0 +1,2 @@',
    '+one',
    '+two',
    'diff --git a/old.txt b/old.txt',
    'deleted file mode 100644',
    '--- a/old.txt',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    '-gone',
    'diff --git a/a.txt b/b.txt',
    'similarity index 100%',
    'rename from a.txt',
    'rename to b.txt',
    'diff --git a/img.png b/img.png',
    'Binary files a/img.png and b/img.png differ',
    ''
  ].join('\n')
  const files = parseDiff(text)
  assert.deepEqual(
    files.map(f => [f.path, f.status, f.binary, f.hunks.length]),
    [
      ['new.txt', 'added', false, 1],
      ['old.txt', 'deleted', false, 1],
      ['b.txt', 'renamed', false, 0],
      ['img.png', 'modified', true, 0]
    ]
  )
})

test('a removed line starting with "--" is not mistaken for a file header', () => {
  const text = [
    'diff --git a/q.sql b/q.sql',
    '--- a/q.sql',
    '+++ b/q.sql',
    '@@ -1,3 +1,2 @@',
    ' select 1;',
    '--- a comment',
    ' select 2;',
    ''
  ].join('\n')
  const [f] = parseDiff(text)
  assert.equal(f!.hunks[0]!.lines.length, 3)
  assert.equal(f!.deletions, 1)
})

test('"\\ No newline" markers are ignored', () => {
  const text = [
    'diff --git a/x b/x',
    '--- a/x',
    '+++ b/x',
    '@@ -1 +1 @@',
    '-a',
    '\\ No newline at end of file',
    '+b',
    '\\ No newline at end of file',
    ''
  ].join('\n')
  const [f] = parseDiff(text)
  assert.equal(f!.hunks[0]!.lines.length, 2)
})

test('visibleNewLines covers added + context, not deleted', () => {
  const [f] = parseDiff(readCase('clean-refactor.diff'))
  assert.deepEqual([...visibleNewLines(f!)].sort((a, b) => a - b), [1, 2, 3, 4, 5])
})
