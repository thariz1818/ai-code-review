import type {ReviewReport} from './review.js'

export function renderMarkdown(r: ReviewReport): string {
  const out: string[] = ['# AI Code Review', '']
  if (r.summary) out.push(`**Summary:** ${r.summary}`, '')
  out.push(
    `Files reviewed: ${r.stats.filesReviewed} · Findings: ${r.findings.length} · Model: \`${r.model}\``,
    ''
  )

  if (r.findings.length === 0) {
    out.push('No issues found.', '')
  } else {
    out.push('## Findings', '')
    r.findings.forEach((f, i) => {
      const range = f.endLine && f.endLine !== f.line ? `${f.line}-${f.endLine}` : `${f.line}`
      out.push(
        `### ${i + 1}. [${f.severity.toUpperCase()} · ${f.category}] ${f.title}`,
        `\`${f.path}:${range}\``,
        '',
        f.explanation
      )
      if (f.suggestion) out.push('', `**Suggestion:** ${f.suggestion}`)
      out.push('')
    })
  }

  const notes: string[] = []
  if (r.stats.filesSkipped.length)
    notes.push(
      `Skipped ${r.stats.filesSkipped.length} file(s): ` +
        r.stats.filesSkipped.map(s => `${s.path} (${s.reason})`).join(', ')
    )
  if (r.stats.droppedFindings)
    notes.push(`Discarded ${r.stats.droppedFindings} finding(s) that did not match the diff.`)
  if (r.stats.failedChunks)
    notes.push(`WARNING: ${r.stats.failedChunks} chunk(s) failed. Results are incomplete.`)
  if (notes.length) out.push('---', ...notes.map(n => `- ${n}`), '')

  const u = r.usage
  const cost = u.costUsd === null ? '' : ` · ~$${u.costUsd.toFixed(4)}`
  out.push(
    `_${u.calls} API call(s) · ${u.inputTokens} input / ${u.outputTokens} output tokens${cost}_`
  )
  return out.join('\n')
}

export function renderJson(r: ReviewReport): string {
  return JSON.stringify(r, null, 2)
}
