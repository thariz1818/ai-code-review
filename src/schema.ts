export const SEVERITIES = ['nit', 'low', 'medium', 'high', 'critical'] as const
export type Severity = (typeof SEVERITIES)[number]

export const CATEGORIES = [
  'bug',
  'security',
  'performance',
  'reliability',
  'maintainability',
  'testing'
] as const
export type Category = (typeof CATEGORIES)[number]

export interface Finding {
  path: string
  line: number
  endLine: number | null
  severity: Severity
  category: Category
  title: string
  explanation: string
  suggestion: string | null
}

export const severityRank = (s: Severity): number => SEVERITIES.indexOf(s)

/** JSON Schema for OpenAI structured outputs (strict mode: every property required, no extras). */
export const REVIEW_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'findings'],
  properties: {
    summary: {type: 'string'},
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'path',
          'line',
          'end_line',
          'severity',
          'category',
          'title',
          'explanation',
          'suggestion'
        ],
        properties: {
          path: {type: 'string'},
          line: {type: 'integer'},
          end_line: {type: ['integer', 'null']},
          severity: {type: 'string', enum: [...SEVERITIES]},
          category: {type: 'string', enum: [...CATEGORIES]},
          title: {type: 'string'},
          explanation: {type: 'string'},
          suggestion: {type: ['string', 'null']}
        }
      }
    }
  }
}

export const SUMMARY_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['summary'],
  properties: {summary: {type: 'string'}}
}

export interface ParsedReview {
  summary: string
  findings: Finding[]
  malformed: number
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Never trust model output: validate each finding, drop the ones that don't fit. */
export function parseReviewResponse(raw: unknown): ParsedReview {
  const obj = isObj(raw) ? raw : {}
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : ''
  const arr = Array.isArray(obj.findings) ? obj.findings : []
  const findings: Finding[] = []
  let malformed = 0

  for (const f of arr) {
    if (!isObj(f)) {
      malformed++
      continue
    }
    const {path, line, severity, category, title, explanation} = f
    if (
      typeof path !== 'string' ||
      !path ||
      typeof line !== 'number' ||
      !Number.isInteger(line) ||
      line < 1 ||
      !SEVERITIES.includes(severity as Severity) ||
      typeof title !== 'string' ||
      !title.trim() ||
      typeof explanation !== 'string'
    ) {
      malformed++
      continue
    }
    const endRaw = f.end_line
    const endLine =
      typeof endRaw === 'number' && Number.isInteger(endRaw) && endRaw >= line
        ? endRaw
        : null
    const suggestion =
      typeof f.suggestion === 'string' && f.suggestion.trim() ? f.suggestion.trim() : null
    findings.push({
      path: path.replace(/^(\.\/|b\/)/, ''),
      line,
      endLine,
      severity: severity as Severity,
      category: CATEGORIES.includes(category as Category) ? (category as Category) : 'bug',
      title: title.trim(),
      explanation: explanation.trim(),
      suggestion
    })
  }
  return {summary, findings, malformed}
}
