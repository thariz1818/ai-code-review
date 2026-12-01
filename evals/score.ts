import type { Finding } from '../src/schema.js'

export interface Expected {
  path: string
  start: number
  end: number
  note?: string
}

const TOLERANCE = 2

export function matches(f: Finding, e: Expected, tol = TOLERANCE): boolean {
  if (f.path !== e.path) return false

  const fEnd = f.endLine ?? f.line

  return f.line <= e.end + tol && fEnd >= e.start - tol
}

export function score(findings: Finding[], expected: Expected[]) {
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

  return {
    expected: expected.length,
    found: matchedExpected.size,
    findings: findings.length,
    truePositives: matchedFindings.size,
    missed: expected.filter((_, i) => !matchedExpected.has(i)),
    extra: findings.filter((_, i) => !matchedFindings.has(i))
  }
}
