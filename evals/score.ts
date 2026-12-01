import type {Finding} from '../src/schema.js'

export interface Expected {
  path: string
  start: number
  end: number
  note?: string
}

const TOLERANCE = 2 // models often cite the signature line or the line after

export function matches(f: Finding, e: Expected, tol = TOLERANCE): boolean {
  if (f.path !== e.path) return false
  const fEnd = f.endLine ?? f.line
  return f.line <= e.end + tol && fEnd >= e.start - tol
}

export function score(findings: Finding[], expected: Expected[]) {
  const found = expected.filter(e => findings.some(f => matches(f, e)))
  const truePositives = findings.filter(f => expected.some(e => matches(f, e)))
  return {
    expected: expected.length,
    found: found.length,
    findings: findings.length,
    truePositives: truePositives.length,
    missed: expected.filter(e => !found.includes(e)),
    extra: findings.filter(f => !truePositives.includes(f))
  }
}
