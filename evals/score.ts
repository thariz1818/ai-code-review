import type {Finding} from '../src/schema.js'

export interface Expected {
  path: string
  start: number
  end: number
  note?: string
}

export interface Forbidden {
  path: string
  start: number
  end: number
  note?: string
}

const TOLERANCE = 2

function matchesCategory(f: Finding, e: Expected | Forbidden): boolean {
  if (!e.note) return true

  const text = `${f.title} ${f.explanation}`.toLowerCase()
  const note = e.note.toLowerCase()

  if (note.includes('secret') || note.includes('credential')) {
    return /secret|credential|api key|access token|password|private key/.test(text)
  }

  if (note.includes('auth')) {
    return /auth|permission|access control|unauthorized/.test(text)
  }

  if (note.includes('off-by-one') || note.includes('index')) {
    return /index|pagination|off.by.one|zero.based|one.based|1.indexed|0.indexed/.test(text)
  }

  if (note.includes('await') || note.includes('promise')) {
    return /await|promise|asynchronous|async/.test(text)
  }

  if (note.includes('sql injection')) {
    return /sql injection|parameterized|query injection/.test(text)
  }

  return true
}

export function matches(
  f: Finding,
  e: Expected | Forbidden,
  tol = TOLERANCE
): boolean {
  if (f.path !== e.path) return false

  const fEnd = f.endLine ?? f.line
  const overlaps = f.line <= e.end + tol && fEnd >= e.start - tol

  return overlaps && matchesCategory(f, e)
}

export function score(
  findings: Finding[],
  expected: Expected[],
  forbidden: Forbidden[] = []
) {
  const matchedFindings = new Set<number>()
  const matchedExpected = new Set<number>()

  for (let i = 0; i < findings.length; i++) {
    for (let j = 0; j < expected.length; j++) {
      if (matchedExpected.has(j)) continue

      const finding = findings[i]
      const issue = expected[j]

      if (finding && issue && matches(finding, issue)) {
        matchedFindings.add(i)
        matchedExpected.add(j)
        break
      }
    }
  }

  const forbiddenFindings = findings
    .map((finding, index) => ({finding, index}))
    .filter(({finding}) =>
      forbidden.some(issue => matches(finding, issue, 0))
    )

  return {
    expected: expected.length,
    found: matchedExpected.size,
    findings: findings.length,
    truePositives: matchedFindings.size,
    missed: expected.filter((_, i) => !matchedExpected.has(i)),
    extra: findings.filter((_, i) => !matchedFindings.has(i)),
    forbidden: forbiddenFindings.map(({finding}) => finding)
  }
}

