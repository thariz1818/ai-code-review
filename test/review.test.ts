import assert from 'node:assert/strict'
import {test} from 'node:test'
import {DEFAULT_CONFIG, type Config} from '../src/config.js'
import {planReview, reviewDiff} from '../src/review.js'
import {renderMarkdown} from '../src/report.js'
import {parseReviewResponse} from '../src/schema.js'
import {FakeClient, finding, makeNewFileDiff, readCase} from './helpers.js'

const cfg = (over: Partial<Config> = {}): Config => ({...DEFAULT_CONFIG, ...over})
const sql = readCase('sql-injection.diff')

test('keeps valid findings and drops ones that point outside the diff', async () => {
  const client = new FakeClient(() => ({
    summary: 'Adds a user search.',
    findings: [
      finding(), // line 16: valid
      finding({line: 999, title: 'Hallucinated line'}),
      finding({path: 'src/other.js', title: 'Wrong file'}),
      {nonsense: true}
    ]
  }))
  const report = await reviewDiff({diffText: sql}, {client, config: cfg()})
  assert.equal(report.findings.length, 1)
  assert.equal(report.findings[0]!.title, 'SQL injection')
  assert.equal(report.stats.droppedFindings, 3)
  assert.equal(report.maxSeverity, 'high')
  assert.equal(report.summary, 'Adds a user search.')
  assert.equal(report.usage.calls, 1)
})

test('filters by min severity, de-duplicates, and sorts by severity', async () => {
  const client = new FakeClient(() => ({
    summary: 's',
    findings: [
      finding({line: 15, severity: 'nit', title: 'Naming', category: 'maintainability'}),
      finding({line: 17, severity: 'medium', title: 'Medium thing', category: 'reliability'}),
      finding({line: 16, severity: 'medium', title: 'Dup (lower)'}),
      finding({line: 16, severity: 'critical', title: 'Dup (higher)'})
    ]
  }))
  const report = await reviewDiff({diffText: sql}, {client, config: cfg({minSeverity: 'low'})})
  assert.deepEqual(report.findings.map(f => f.title), ['Dup (higher)', 'Medium thing'])
})

test('a failing chunk does not abort the review and is reported', async () => {
  const client = new FakeClient(() => {
    throw new Error('boom')
  })
  const report = await reviewDiff({diffText: sql}, {client, config: cfg()})
  assert.equal(report.stats.failedChunks, 1)
  assert.equal(report.findings.length, 0)
  assert.match(renderMarkdown(report), /chunk\(s\) failed/)
})

test('large diffs are split across calls and merged with one summary call', async () => {
  const diffText = makeNewFileDiff('a.ts', 700) + makeNewFileDiff('b.ts', 700)
  const config = cfg({chunkTokens: 4000, concurrency: 2})
  assert.ok(planReview(diffText, config).chunks.length > 1)
  const client = new FakeClient(req =>
    req.schemaName === 'pr_summary'
      ? {summary: 'Merged summary.'}
      : {summary: 'Part summary.', findings: []}
  )
  const report = await reviewDiff({diffText}, {client, config})
  const reviewCalls = client.calls.filter(c => c.schemaName === 'code_review').length
  assert.equal(reviewCalls, report.stats.chunks)
  assert.equal(client.calls.filter(c => c.schemaName === 'pr_summary').length, 1)
  assert.equal(report.summary, 'Merged summary.')
})

test('excluded files are never sent to the model', async () => {
  const diffText = makeNewFileDiff('yarn.lock', 10) + makeNewFileDiff('src/a.ts', 10)
  const client = new FakeClient(() => ({summary: '', findings: []}))
  const report = await reviewDiff({diffText}, {client, config: cfg()})
  assert.ok(!client.calls[0]!.user.includes('yarn.lock'))
  assert.equal(report.stats.filesSkipped[0]!.path, 'yarn.lock')
})

test('prompt marks the diff as untrusted data', async () => {
  const client = new FakeClient(() => ({summary: '', findings: []}))
  await reviewDiff({diffText: sql}, {client, config: cfg({instructions: 'Use Result types.'})})
  assert.match(client.calls[0]!.system, /untrusted data/)
  assert.match(client.calls[0]!.system, /Use Result types\./)
})

test('parseReviewResponse tolerates garbage', () => {
  assert.deepEqual(parseReviewResponse(null), {summary: '', findings: [], malformed: 0})
  assert.equal(parseReviewResponse({findings: [finding({severity: 'bogus'})]}).malformed, 1)
  assert.equal(parseReviewResponse({findings: [finding({path: './src/x.js'})]}).findings[0]!.path, 'src/x.js')
})
