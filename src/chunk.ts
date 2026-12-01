import {FileDiff, Hunk, renderHunkLines} from './diff.js'

/** Rough estimate (~3.5 chars/token for code). Deliberately conservative, no tokenizer dependency. */
export function estimateTokens(s: string): number {
  return Math.ceil(s.length / 3.5)
}

export interface FilePart {
  path: string
  status: string
  text: string
  tokens: number
  part: number
  ofParts: number
}

export interface Chunk {
  parts: FilePart[]
  tokens: number
}

export interface SkippedFile {
  path: string
  reason: string
}

function hunkSegments(h: Hunk, maxTokens: number): string[] {
  const head = `@@ -${h.oldStart} +${h.newStart} @@`
  const body = renderHunkLines(h)
  const whole = [head, ...body].join('\n')
  if (estimateTokens(whole) <= maxTokens) return [whole]

  // Oversized hunk: split into line windows, repeating the hunk header.
  const contHead = `${head} (continued)`
  const segs: string[] = []
  let cur: string[] = [contHead]
  let curTok = estimateTokens(contHead)
  for (const l of body) {
    const t = estimateTokens(l) + 1
    if (curTok + t > maxTokens && cur.length > 1) {
      segs.push(cur.join('\n'))
      cur = [contHead]
      curTok = estimateTokens(contHead)
    }
    cur.push(l)
    curTok += t
  }
  if (cur.length > 1) segs.push(cur.join('\n'))
  return segs
}

/** Split one file into parts that each fit the budget, cutting at hunk boundaries when possible. */
export function splitFile(file: FileDiff, budget: number): FilePart[] {
  const header = `### ${file.path} (${file.status})`
  const room = Math.max(budget - estimateTokens(header) - 20, 100)
  const segments = file.hunks.flatMap(h => hunkSegments(h, room))

  const groups: string[][] = []
  let cur: string[] = []
  let curTok = 0
  for (const seg of segments) {
    const t = estimateTokens(seg) + 1
    if (curTok + t > room && cur.length) {
      groups.push(cur)
      cur = []
      curTok = 0
    }
    cur.push(seg)
    curTok += t
  }
  if (cur.length) groups.push(cur)

  return groups.map((g, i) => {
    const marker = groups.length > 1 ? ` [part ${i + 1}/${groups.length}]` : ''
    const text = `${header}${marker}\n${g.join('\n')}`
    return {
      path: file.path,
      status: file.status,
      text,
      tokens: estimateTokens(text),
      part: i + 1,
      ofParts: groups.length
    }
  })
}

/** Pack file parts, in order, into chunks that each fit the token budget. */
export function chunkFiles(
  files: FileDiff[],
  budget: number
): {chunks: Chunk[]; skipped: SkippedFile[]} {
  const skipped: SkippedFile[] = []
  const chunks: Chunk[] = []
  let cur: Chunk = {parts: [], tokens: 0}

  for (const file of files) {
    if (file.binary) {
      skipped.push({path: file.path, reason: 'binary file'})
      continue
    }
    if (file.hunks.length === 0) {
      skipped.push({path: file.path, reason: 'no textual changes (rename/mode only)'})
      continue
    }
    for (const part of splitFile(file, budget)) {
      if (cur.tokens + part.tokens > budget && cur.parts.length) {
        chunks.push(cur)
        cur = {parts: [], tokens: 0}
      }
      cur.parts.push(part)
      cur.tokens += part.tokens
    }
  }
  if (cur.parts.length) chunks.push(cur)
  return {chunks, skipped}
}
