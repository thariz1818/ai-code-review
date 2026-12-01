import assert from 'node:assert/strict'
import {test} from 'node:test'
import {matchesFilters} from '../src/glob.js'

test('excludes lockfiles at any depth, keeps source', () => {
  const f = ['!**/*.lock', '!**/dist/**']
  assert.equal(matchesFilters('yarn.lock', f), false)
  assert.equal(matchesFilters('a/b/Cargo.lock', f), false)
  assert.equal(matchesFilters('src/index.ts', f), true)
})

test('** matches nested directories and zero directories', () => {
  const f = ['src/**/*.ts']
  assert.equal(matchesFilters('src/a.ts', f), true)
  assert.equal(matchesFilters('src/a/b/c.ts', f), true)
  assert.equal(matchesFilters('lib/a.ts', f), false)
  assert.equal(matchesFilters('src/a.js', f), false)
})

test('patterns without a slash match basenames; excludes beat includes', () => {
  assert.equal(matchesFilters('deep/dir/x.min.js', ['!*.min.js']), false)
  assert.equal(matchesFilters('src/a.ts', ['*.ts', '!src/**']), false)
})

test('regex metacharacters in patterns are escaped', () => {
  assert.equal(matchesFilters('a+b.ts', ['a+b.ts']), true)
  assert.equal(matchesFilters('aab.ts', ['a+b.ts']), false)
})
