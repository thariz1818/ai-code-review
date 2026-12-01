import {readFileSync, readdirSync} from 'node:fs'
import type {LlmClient, LlmRequest, LlmResponse} from '../src/llm.js'

export const caseDir = new URL('../evals/cases/', import.meta.url)
export const readCase = (name: string): string =>
  readFileSync(new URL(name, caseDir), 'utf8')
export const caseFiles = (): string[] =>
  readdirSync(caseDir).filter(f => f.endsWith('.diff'))

/** Synthetic diff that adds a new file with n lines. */
export function makeNewFileDiff(path: string, n: number): string {
  const body = Array.from({length: n}, (_, i) => `+const value${i + 1} = compute(${i + 1}) // padding padding`)
  return [
    `diff --git a/${path} b/${path}`,
    'new file mode 100644',
    'index 0000000..1111111',
    '--- /dev/null',
    `+++ b/${path}`,
    `@@ -0,0 +1,${n} @@`,
    ...body,
    ''
  ].join('\n')
}

export class FakeClient implements LlmClient {
  readonly model = 'fake-model'
  calls: LlmRequest[] = []
  constructor(private respond: (req: LlmRequest, callNo: number) => unknown) {}
  async complete(req: LlmRequest): Promise<LlmResponse> {
    this.calls.push(req)
    return {json: this.respond(req, this.calls.length), inputTokens: 100, outputTokens: 20}
  }
}

export const finding = (over: Record<string, unknown> = {}) => ({
  path: 'src/users.js',
  line: 16,
  end_line: null,
  severity: 'high',
  category: 'security',
  title: 'SQL injection',
  explanation: 'User input is concatenated into SQL.',
  suggestion: 'Use a parameterized query.',
  ...over
})
