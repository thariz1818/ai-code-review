/** Minimal glob matcher: `*`, `**`, `?`. Patterns without a `/` match the basename at any depth. */
export function globToRegExp(glob: string): RegExp {
  const g = glob.includes('/') ? glob : `**/${glob}`
  let re = ''
  for (let i = 0; i < g.length; i++) {
    const c = g[i]!
    if (c === '*') {
      if (g[i + 1] === '*') {
        if (g[i + 2] === '/') {
          re += '(?:.*/)?'
          i += 2
        } else {
          re += '.*'
          i += 1
        }
      } else {
        re += '[^/]*'
      }
    } else if (c === '?') {
      re += '[^/]'
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`^${re}$`)
}

/**
 * `!pattern` excludes. If any include patterns exist, a path must match one of them.
 * Excludes always win.
 */
export function matchesFilters(path: string, filters: string[]): boolean {
  const excludes = filters.filter(f => f.startsWith('!')).map(f => f.slice(1))
  const includes = filters.filter(f => !f.startsWith('!'))
  if (excludes.some(p => globToRegExp(p).test(path))) return false
  if (includes.length === 0) return true
  return includes.some(p => globToRegExp(p).test(path))
}
