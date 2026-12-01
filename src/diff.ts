export type LineType = 'add' | 'del' | 'ctx'

export interface DiffLine {
  type: LineType
  text: string
  oldLine?: number
  newLine?: number
}

export interface Hunk {
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  lines: DiffLine[]
}

export type FileStatus = 'added' | 'deleted' | 'modified' | 'renamed'

export interface FileDiff {
  path: string
  oldPath: string
  status: FileStatus
  binary: boolean
  hunks: Hunk[]
  additions: number
  deletions: number
}

const HUNK_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const GIT_HEADER_RE = /^diff --git a\/(.+) b\/(.+)$/

/** Parse `git diff` output (use --src-prefix=a/ --dst-prefix=b/). */
export function parseDiff(text: string): FileDiff[] {
  const lines = text.split('\n')
  const files: FileDiff[] = []
  let file: FileDiff | null = null
  let hunk: Hunk | null = null
  let oldNo = 0
  let newNo = 0
  let remOld = 0
  let remNew = 0

  for (const line of lines) {
    // Inside a hunk, the header counts tell us exactly how many lines belong to it.
    // This is what stops a deleted line like "-- comment" (rendered "--- comment")
    // from being mistaken for a file header.
    if (hunk && (remOld > 0 || remNew > 0)) {
      const ch = line[0]
      if (ch === '\\') continue // "\ No newline at end of file"
      if (ch === '+') {
        hunk.lines.push({type: 'add', text: line.slice(1), newLine: newNo++})
        remNew--
      } else if (ch === '-') {
        hunk.lines.push({type: 'del', text: line.slice(1), oldLine: oldNo++})
        remOld--
      } else {
        hunk.lines.push({
          type: 'ctx',
          text: line.slice(1),
          oldLine: oldNo++,
          newLine: newNo++
        })
        remOld--
        remNew--
      }
      continue
    }

    const header = GIT_HEADER_RE.exec(line)
    if (header) {
      file = {
        oldPath: header[1]!,
        path: header[2]!,
        status: header[1] === header[2] ? 'modified' : 'renamed',
        binary: false,
        hunks: [],
        additions: 0,
        deletions: 0
      }
      files.push(file)
      hunk = null
      continue
    }
    if (!file) continue

    if (line.startsWith('new file mode')) file.status = 'added'
    else if (line.startsWith('deleted file mode')) file.status = 'deleted'
    else if (line.startsWith('Binary files') || line.startsWith('GIT binary patch'))
      file.binary = true
    else {
      const m = HUNK_RE.exec(line)
      if (m) {
        oldNo = Number(m[1])
        newNo = Number(m[3])
        remOld = m[2] === undefined ? 1 : Number(m[2])
        remNew = m[4] === undefined ? 1 : Number(m[4])
        hunk = {
          oldStart: oldNo,
          oldCount: remOld,
          newStart: newNo,
          newCount: remNew,
          lines: []
        }
        file.hunks.push(hunk)
      }
    }
  }

  for (const f of files) {
    for (const h of f.hunks) {
      for (const l of h.lines) {
        if (l.type === 'add') f.additions++
        else if (l.type === 'del') f.deletions++
      }
    }
  }
  return files
}

/** New-file line numbers that appear in the diff (added + context lines). */
export function visibleNewLines(file: FileDiff): Set<number> {
  const s = new Set<number>()
  for (const h of file.hunks)
    for (const l of h.lines) if (l.newLine !== undefined) s.add(l.newLine)
  return s
}

const MAX_LINE_CHARS = 500

/** Render a line with a line-number gutter the model can cite. */
export function renderLine(l: DiffLine): string {
  const text =
    l.text.length > MAX_LINE_CHARS
      ? `${l.text.slice(0, MAX_LINE_CHARS)} …[truncated]`
      : l.text
  const no = l.newLine === undefined ? '' : String(l.newLine)
  const mark = l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' '
  return `${no.padStart(5)} ${mark}| ${text}`
}

export function renderHunkLines(h: Hunk): string[] {
  return h.lines.map(renderLine)
}
