/**
 * Eval harness: runs the reviewer over seeded-bug diffs and scores it.
 *
 *   npm run eval                      # default model from config
 *   npm run eval -- --model <name>    # compare models/prompts, results saved to evals/results/
 *
 * Metrics (per case and overall; see score.ts):
 *   recall    = seeded bugs that were found / seeded bugs
 *   precision = findings that match a seeded bug / all findings
 *               (approximate: a real bug you did not seed counts against it)
 *   clean-case false positives = findings reported on the case with no seeded bugs
 */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {loadConfig} from '../src/config.js'
import {OpenAiClient} from '../src/llm.js'
import {reviewDiff, type ReviewReport} from '../src/review.js'
import {score, type Expected, type Forbidden} from './score.js'

interface Case {
  id: string
  diff: string
  expected: Expected[]
  forbidden?: Forbidden[]
}

async function main() {
  try {
    process.loadEnvFile()
  } catch {
    // no .env
  }
  const {values} = parseArgs({
    options: {model: {type: 'string'}, config: {type: 'string'}},
    allowPositionals: false
  })
  const here = dirname(fileURLToPath(import.meta.url))
  const config = loadConfig({configPath: values.config, overrides: {model: values.model}})
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set')
  const client = new OpenAiClient(config.model, {
    apiKey,
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
    baseURL: process.env.OPENAI_BASE_URL
  })

  const cases = JSON.parse(readFileSync(join(here, 'cases.json'), 'utf8')) as Case[]
  let exp = 0
  let found = 0
  let fnd = 0
  let tp = 0
  let cleanFp = 0
  let inTok = 0
  let outTok = 0
  const rows: unknown[] = []

  console.log(`Model: ${config.model}\n`)
  for (const c of cases) {
    const diffText = readFileSync(join(here, c.diff), 'utf8')
    const report: ReviewReport = await reviewDiff({diffText}, {client, config})
    const s = score(report.findings, c.expected, c.forbidden ?? [])
    exp += s.expected
    found += s.found
    fnd += s.findings
    tp += s.truePositives
    if (c.expected.length === 0) cleanFp += s.findings
    inTok += report.usage.inputTokens
    outTok += report.usage.outputTokens
    const status = s.missed.length === 0 && s.forbidden.length === 0 && (c.expected.length > 0 || s.findings === 0) ? 'PASS' : 'FAIL'
    console.log(`${status}  ${c.id.padEnd(20)} found ${s.found}/${s.expected}, ${s.findings} finding(s), ${s.extra.length} extra`)
    for (const m of s.missed) console.log(`        missed: ${m.path}:${m.start}-${m.end} ${m.note ?? ''}`)
    for (const x of s.extra) console.log(`        extra:  ${x.path}:${x.line} [${x.severity}] ${x.title}`)
    for (const x of s.forbidden) console.log(`        forbidden: ${x.path}:${x.line} [${x.severity}] ${x.title}`)
    rows.push({id: c.id, ...s, findingsDetail: report.findings})
  }

  const recall = exp ? found / exp : 1
  const precision = fnd ? tp / fnd : 1
  console.log(`\nRecall:    ${(recall * 100).toFixed(0)}% (${found}/${exp})`)
  console.log(`Precision: ${(precision * 100).toFixed(0)}% (${tp}/${fnd})`)
  console.log(`False positives on clean case: ${cleanFp}`)
  console.log(`Tokens: ${inTok} in / ${outTok} out`)

  const dir = join(here, 'results')
  mkdirSync(dir, {recursive: true})
  const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${config.model}.json`)
  writeFileSync(file, JSON.stringify({model: config.model, recall, precision, cleanFp, inTok, outTok, rows}, null, 2))
  console.log(`\nSaved ${file}`)
}

main().catch(e => {
  console.error(`error: ${(e as Error).message}`)
  process.exit(2)
})
