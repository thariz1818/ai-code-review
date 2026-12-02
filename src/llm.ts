import OpenAI from 'openai'

export interface LlmRequest {
  system: string
  user: string
  schemaName: string
  schema: Record<string, unknown>
}

export interface LlmResponse {
  json: unknown
  inputTokens: number
  outputTokens: number
}

/** The only thing the rest of the app knows about the model. Swap or fake it freely. */
export interface LlmClient {
  readonly model: string
  complete(req: LlmRequest): Promise<LlmResponse>
}

export class OpenAiClient implements LlmClient {
  private client: OpenAI

  constructor(
    readonly model: string,
    opts: {apiKey: string; timeoutMs: number; maxRetries: number; baseURL?: string}
  ) {
    // The SDK already retries 429/5xx/timeouts with backoff.
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      timeout: opts.timeoutMs,
      maxRetries: opts.maxRetries,
      baseURL: opts.baseURL
    })
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    let inputTokens = 0
    let outputTokens = 0
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await this.client.chat.completions.create({
        model: this.model,
        // Reproducible evals for local models. Skipped for hosted OpenAI models, which may reject these.
        ...(process.env.OPENAI_BASE_URL ? {temperature: 0, seed: 42} : {}),
        messages: [
          {role: 'system', content: req.system},
          {role: 'user', content: req.user}
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {name: req.schemaName, strict: true, schema: req.schema}
        }
      })
      inputTokens += res.usage?.prompt_tokens ?? 0
      outputTokens += res.usage?.completion_tokens ?? 0
      const msg = res.choices[0]?.message
      if (msg?.refusal) throw new Error(`Model refused the request: ${msg.refusal}`)
      if (msg?.content) {
        try {
          return {json: JSON.parse(msg.content), inputTokens, outputTokens}
        } catch {
          // malformed JSON: retry once
        }
      }
    }
    throw new Error('Model did not return valid JSON after 2 attempts')
  }
}
