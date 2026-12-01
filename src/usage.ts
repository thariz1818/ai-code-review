export interface Pricing {
  inputPerMTok: number
  outputPerMTok: number
}

export interface Usage {
  calls: number
  inputTokens: number
  outputTokens: number
  /** null unless pricing is configured; prices change, so none are hardcoded. */
  costUsd: number | null
}

export class UsageTracker {
  private calls = 0
  private inputTokens = 0
  private outputTokens = 0

  constructor(private pricing: Pricing | null) {}

  add(inputTokens: number, outputTokens: number): void {
    this.calls++
    this.inputTokens += inputTokens
    this.outputTokens += outputTokens
  }

  snapshot(): Usage {
    const p = this.pricing
    return {
      calls: this.calls,
      inputTokens: this.inputTokens,
      outputTokens: this.outputTokens,
      costUsd: p
        ? (this.inputTokens * p.inputPerMTok + this.outputTokens * p.outputPerMTok) / 1e6
        : null
    }
  }
}
