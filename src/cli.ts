#!/usr/bin/env node
import {readFileSync, writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {loadConfig, type Config} from './config.js'
import {getGitDiff} from './git.js'
import {renderJson, renderMarkdown} from './report.js'
import {planReview, reviewDiff} from './review.js'
import {SEVERITIES, severityRank, type Severity} from './schema.js'

const HELP = `ai-review: review a git diff with an LLM

Usage:
  ai-review [options]                 review current branch vs. auto-detected base
  git diff | ai-review --stdin        review a diff from stdin

Input (pick one):
  --base <ref>        base ref (default: origin/main, origin/master, main, master)
  --head <ref>        head ref (default: HEAD)
  --staged            review staged changes
  --file <path>       read a unified git diff from a file
  --stdin             read a unified git diff from stdin

Options:
  --model <name>        model to use (or set REVIEW_MODEL)
  --config <path>       config file (default: ./review.config.json)
  --max-files <n>       max files to review (0 = no limit)
  --min-severity <s>    hide findings below: ${SEVERITIES.join(' | ')}
  --fail-on <s>         exit 1 if any finding is at or above this severity
  --format <md|json>    output format (default: md)
  --out <path>          write the report to a file instead of stdout
  --dry-run             show files/chunks/token estimates; make no API calls
  --quiet               no progress output
  -h, --help
`

async function readStdin(): Promise<string> {
  const parts: Buffer[] = []
  for await (const c of process.stdin) parts.push(c as Buffer)
  return Buffer.concat(parts).toString('utf8')
}

function asSeverity(v: string | undefined, flag: string): Severity | undefined {
  if (v === undefined) return undefined
  if (!SEVERITIES.includes(v as Severity))
    throw new Error(`--${flag} must be one of: ${SEVERITIES.join(', ')}`)
  return v as Severity
}

async function main(): Promise<number> {
  try {
    process.loadEnvFile()
  } catch {
    // no .env file: fine
  }

  const {values} = parseArgs({
    options: {
      base: {type: 'string'},
      head: {type: 'string'},
      staged: {type: 'boolean'},
      file: {type: 'string'},
      stdin: {type: 'boolean'},
      model: {type: 'string'},
      config: {type: 'string'},
      'max-files': {type: 'string'},
      'min-severity': {type: 'string'},
      'fail-on': {type: 'string'},
      format: {type: 'string'},
      out: {type: 'string'},
      'dry-run': {type: 'boolean'},
      quiet: {type: 'boolean'},
      help: {type: 'boolean', short: 'h'}
    },
    allowPositionals: false
  })

  if (values.help) {
    process.stdout.write(HELP)
    return 0
  }
  const format = values.format ?? 'md'
  if (format !== 'md' && format !== 'json') throw new Error('--format must be md or json')
  const failOn = asSeverity(values['fail-on'], 'fail-on')

  const overrides: Partial<Config> = {
    model: values.model,
    minSeverity: asSeverity(values['min-severity'], 'min-severity'),
    maxFiles: values['max-files'] === undefined ? undefined : Number(values['max-files'])
  }
  const config = loadConfig({configPath: values.config, overrides})

  // 1. Get the diff
  let diffText: string
  let description = ''
  if (values.stdin) diffText = await readStdin()
  else if (values.file) diffText = readFileSync(values.file, 'utf8')
  else {
    const g = await getGitDiff({
      cwd: process.cwd(),
      base: values.base,
      head: values.head,
      staged: values.staged
    })
    diffText = g.diff
    description = g.description
  }
  if (!diffText.trim()) {
    process.stderr.write('No changes to review.\n')
    return 0
  }

  // 2. Dry run: show the plan, spend nothing
  if (values['dry-run']) {
    const plan = planReview(diffText, config)
    const lines = [
      `Files to review: ${plan.files.length}`,
      `Chunks: ${plan.chunks.length} (budget ${config.chunkTokens} tokens each)`,
      `Estimated input tokens: ~${plan.chunks.reduce((s, c) => s + c.tokens, 0)}`,
      ...plan.chunks.map(
        (c, i) => `  chunk ${i + 1}: ~${c.tokens} tokens, ${c.parts.map(p => p.path).join(', ')}`
      ),
      ...plan.skipped.map(s => `  skipped ${s.path}: ${s.reason}`)
    ]
    process.stdout.write(lines.join('\n') + '\n')
    return 0
  }

  // 3. Review
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set (export it or put it in .env).')
  // Loaded lazily so --dry-run and --help work without the SDK or an API key.
  const {OpenAiClient} = await import('./llm.js')
  const client = new OpenAiClient(config.model, {
    apiKey,
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
    baseURL: process.env.OPENAI_BASE_URL
  })
  const report = await reviewDiff(
    {diffText, description},
    {
      client,
      config,
      onProgress: values.quiet ? undefined : m => process.stderr.write(`${m}\n`)
    }
  )

  const text = format === 'json' ? renderJson(report) : renderMarkdown(report)
  if (values.out) writeFileSync(values.out, text + '\n')
  else process.stdout.write(text + '\n')

  if (report.stats.failedChunks > 0) return 2
  if (failOn && report.findings.some(f => severityRank(f.severity) >= severityRank(failOn)))
    return 1
  return 0
}

main().then(
  code => process.exit(code),
  err => {
    process.stderr.write(`error: ${(err as Error).message}\n`)
    process.exit(2)
  }
)
// Testing AI code review functionality
