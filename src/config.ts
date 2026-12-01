import {existsSync, readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {SEVERITIES, type Severity} from './schema.js'
import type {Pricing} from './usage.js'

export interface Config {
  model: string
  /** 0 = no limit */
  maxFiles: number
  chunkTokens: number
  concurrency: number
  timeoutMs: number
  maxRetries: number
  minSeverity: Severity
  pathFilters: string[]
  instructions: string
  pricing: Pricing | null
}

export const DEFAULT_PATH_FILTERS = [
  '!**/*.lock',
  '!**/package-lock.json',
  '!**/node_modules/**',
  '!**/dist/**',
  '!**/build/**',
  '!**/vendor/**',
  '!**/*.min.js',
  '!**/*.map',
  '!**/*.snap',
  '!**/*.svg',
  '!**/*.png',
  '!**/*.jpg',
  '!**/*.jpeg',
  '!**/*.gif',
  '!**/*.pdf',
  '!**/*.pb.go',
  '!**/gen/**'
]

export const DEFAULT_CONFIG: Config = {
  // Mid-tier default; override with --model or REVIEW_MODEL. Check current model names before relying on it.
  model: 'gpt-5.6-terra',
  maxFiles: 60,
  chunkTokens: 12000,
  concurrency: 3,
  timeoutMs: 120_000,
  maxRetries: 3,
  minSeverity: 'low',
  pathFilters: DEFAULT_PATH_FILTERS,
  instructions: '',
  pricing: null
}

export function loadConfig(opts: {
  configPath?: string
  overrides?: Partial<Config>
  cwd?: string
}): Config {
  const cwd = opts.cwd ?? process.cwd()
  let fromFile: Partial<Config> = {}
  const explicit = opts.configPath
  const path = resolve(cwd, explicit ?? 'review.config.json')
  if (existsSync(path)) {
    try {
      fromFile = JSON.parse(readFileSync(path, 'utf8')) as Partial<Config>
    } catch (e) {
      throw new Error(`Could not parse ${path}: ${(e as Error).message}`)
    }
  } else if (explicit) {
    throw new Error(`Config file not found: ${path}`)
  }

  const defined = <T extends object>(o: T): Partial<T> =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>

  const env: Partial<Config> = {}
  if (process.env.REVIEW_MODEL) env.model = process.env.REVIEW_MODEL

  const cfg: Config = {
    ...DEFAULT_CONFIG,
    ...defined(fromFile),
    ...env,
    ...defined(opts.overrides ?? {})
  }
  validateConfig(cfg)
  return cfg
}

export function validateConfig(c: Config): void {
  if (!c.model) throw new Error('config.model must not be empty')
  if (!Number.isInteger(c.maxFiles) || c.maxFiles < 0)
    throw new Error('config.maxFiles must be an integer >= 0')
  if (!Number.isInteger(c.chunkTokens) || c.chunkTokens < 1000)
    throw new Error('config.chunkTokens must be an integer >= 1000')
  if (!Number.isInteger(c.concurrency) || c.concurrency < 1 || c.concurrency > 16)
    throw new Error('config.concurrency must be between 1 and 16')
  if (!SEVERITIES.includes(c.minSeverity))
    throw new Error(`config.minSeverity must be one of: ${SEVERITIES.join(', ')}`)
  if (!Array.isArray(c.pathFilters)) throw new Error('config.pathFilters must be an array')
}
