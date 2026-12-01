import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

const run = promisify(execFile)

async function git(args: string[], cwd: string): Promise<string> {
  const {stdout} = await run('git', args, {cwd, maxBuffer: 256 * 1024 * 1024})
  return stdout
}

/** Refs come from the CLI; reject anything that could be parsed as a git option. */
function assertRef(ref: string): void {
  if (!ref || ref.startsWith('-') || /\s/.test(ref)) throw new Error(`Invalid git ref: "${ref}"`)
}

export async function detectBase(cwd: string): Promise<string> {
  for (const candidate of ['origin/main', 'origin/master', 'main', 'master']) {
    try {
      await git(['rev-parse', '--verify', '--quiet', candidate], cwd)
      return candidate
    } catch {
      // try next
    }
  }
  throw new Error('Could not detect a base branch (tried origin/main, origin/master, main, master). Pass --base.')
}

export interface GitDiff {
  diff: string
  /** Commit subjects, used as lightweight PR context. */
  description: string
}

export async function getGitDiff(opts: {
  cwd: string
  base?: string
  head?: string
  staged?: boolean
}): Promise<GitDiff> {
  const common = ['diff', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '-U3']
  if (opts.staged) {
    return {diff: await git([...common, '--cached'], opts.cwd), description: ''}
  }
  const base = opts.base ?? (await detectBase(opts.cwd))
  const head = opts.head ?? 'HEAD'
  assertRef(base)
  assertRef(head)
  const diff = await git([...common, `${base}...${head}`, '--'], opts.cwd)
  let description = ''
  try {
    description = (await git(['log', '--format=- %s', '-n', '30', `${base}..${head}`], opts.cwd)).trim()
  } catch {
    // commit messages are best-effort
  }
  return {diff, description}
}
