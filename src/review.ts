import {chunkFiles, type Chunk, type SkippedFile} from './chunk.js'
import type {Config} from './config.js'
import {parseDiff, visibleNewLines, type FileDiff} from './diff.js'
import {matchesFilters} from './glob.js'
import type {LlmClient} from './llm.js'
import {
  SUMMARY_SYSTEM,
  buildReviewPrompt,
  buildSummaryPrompt,
  buildSystemPrompt
} from './prompts.js'
import {
  REVIEW_SCHEMA,
  SUMMARY_SCHEMA,
  parseReviewResponse,
  severityRank,
  type Finding,
  type Severity
} from './schema.js'
import {UsageTracker, type Usage} from './usage.js'

export interface ReviewInput {
  diffText: string
  title?: string
  description?: string
}

export interface ReviewReport {
  model: string
  summary: string
  maxSeverity: Severity | null
  findings: Finding[]
  stats: {
    filesReviewed: number
    filesSkipped: SkippedFile[]
    chunks: number
    /** Findings discarded: malformed, or pointing at a line that is not in the diff. */
    droppedFindings: number
    failedChunks: number
  }
  usage: Usage
}

export interface Plan {
  files: FileDiff[]
  chunks: Chunk[]
  skipped: SkippedFile[]
}

/** Parse, filter, cap, and chunk. Pure, no API calls (also powers --dry-run). */
export function planReview(diffText: string, config: Config): Plan {
  const skipped: SkippedFile[] = []
  const kept: FileDiff[] = []
  for (const f of parseDiff(diffText)) {
    if (matchesFilters(f.path, config.pathFilters)) kept.push(f)
    else skipped.push({path: f.path, reason: 'excluded by path filters'})
  }
  const files = config.maxFiles > 0 ? kept.slice(0, config.maxFiles) : kept
  for (const f of kept.slice(files.length))
    skipped.push({path: f.path, reason: `over max files (${config.maxFiles})`})

  const packed = chunkFiles(files, config.chunkTokens)
  skipped.push(...packed.skipped)
  return {files, chunks: packed.chunks, skipped}
}

export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    for (;;) {
      const i = next++
      if (i >= items.length) return
      out[i] = await fn(items[i]!, i)
    }
  }
  await Promise.all(Array.from({length: Math.min(limit, items.length)}, worker))
  return out
}

export async function reviewDiff(
  input: ReviewInput,
  opts: {client: LlmClient; config: Config; onProgress?: (msg: string) => void}
): Promise<ReviewReport> {
  const {client, config, onProgress} = opts
  const plan = planReview(input.diffText, config)
  const usage = new UsageTracker(config.pricing)
  const system = buildSystemPrompt(config.instructions)
  const visible = new Map(plan.files.map(f => [f.path, visibleNewLines(f)]))

  let failedChunks = 0
  const results = await mapLimit(plan.chunks, config.concurrency, async (chunk, i) => {
    try {
      const res = await client.complete({
        system,
        user: buildReviewPrompt(chunk, input),
        schemaName: 'code_review',
        schema: REVIEW_SCHEMA
      })
      usage.add(res.inputTokens, res.outputTokens)
      onProgress?.(`reviewed chunk ${i + 1}/${plan.chunks.length}`)
      return parseReviewResponse(res.json)
    } catch (e) {
      failedChunks++
      onProgress?.(`chunk ${i + 1}/${plan.chunks.length} failed: ${(e as Error).message}`)
      return null
    }
  })

  // Merge: validate anchors, filter by severity, de-duplicate.
  let dropped = 0
  const best = new Map<string, Finding>()
  const summaries: string[] = []
  for (const r of results) {
    if (!r) continue
    dropped += r.malformed
    if (r.summary) summaries.push(r.summary)
    for (const f of r.findings) {
      // A finding must point at a line that actually appears in the diff for that file.
      if (!visible.get(f.path)?.has(f.line)) {
        dropped++
        continue
      }
      if (severityRank(f.severity) < severityRank(config.minSeverity)) continue
      const key = `${f.path}:${f.line}:${f.category}`
      const prev = best.get(key)
      if (!prev || severityRank(f.severity) > severityRank(prev.severity)) best.set(key, f)
    }
  }
  const findings = [...best.values()].sort(
    (a, b) =>
      severityRank(b.severity) - severityRank(a.severity) ||
      a.path.localeCompare(b.path) ||
      a.line - b.line
  )

  let summary = summaries[0] ?? ''
  if (summaries.length > 1) {
    try {
      const res = await client.complete({
        system: SUMMARY_SYSTEM,
        user: buildSummaryPrompt(summaries, plan.files.length),
        schemaName: 'pr_summary',
        schema: SUMMARY_SCHEMA
      })
      usage.add(res.inputTokens, res.outputTokens)
      const s = (res.json as {summary?: unknown}).summary
      summary = typeof s === 'string' && s.trim() ? s.trim() : summaries.join(' ')
    } catch {
      summary = summaries.join(' ')
    }
  }

  return {
    model: client.model,
    summary,
    maxSeverity: findings[0]?.severity ?? null,
    findings,
    stats: {
      filesReviewed: plan.files.length,
      filesSkipped: plan.skipped,
      chunks: plan.chunks.length,
      droppedFindings: dropped,
      failedChunks
    },
    usage: usage.snapshot()
  }
}
