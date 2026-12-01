# ai-code-review

A CLI that reviews a git diff with an LLM and returns **structured, line-anchored findings**.
Inspired by FluxNinja's `openai-pr-reviewer` GitHub Action, rebuilt as a standalone tool:
no GitHub dependency, current OpenAI SDK, strict JSON output, and an eval suite to measure quality.

```bash
export OPENAI_API_KEY=sk-...
ai-review                       # review current branch vs origin/main (or master/main)
ai-review --staged              # review staged changes
git diff HEAD~3 | ai-review --stdin
ai-review --dry-run             # show files, chunks, token estimate; no API calls
ai-review --fail-on high        # exit 1 if any finding is high or critical (pre-push / CI)
```

## Setup

```bash
npm install
npm run build && npm link       # exposes `ai-review`; or use `npm run dev -- <args>`
cp .env.example .env            # add OPENAI_API_KEY
```

Requires Node 20.12+ (uses `process.loadEnvFile` and `util.parseArgs`).

## How it works

```
git diff ─► parseDiff ─► path filters ─► chunk by token budget ─► LLM (parallel, structured JSON)
                                                                       │
        markdown / JSON report ◄─ sort + dedupe ◄─ validate anchors ◄──┘
```

- **Parsing**: hunk-count-aware unified diff parser (handles renames, binaries, `\ No newline`, and removed lines that begin with `--`).
- **Chunking**: files are packed into chunks under a token budget; oversized files are split at hunk boundaries, and oversized hunks into line windows. Very long lines are truncated.
- **Structured output**: the model must return JSON matching a strict schema (`path`, `line`, `severity`, `category`, `title`, `explanation`, `suggestion`).
- **Anti-hallucination**: every finding must cite a line that actually appears in the diff for that file. Anything else is dropped and counted.
- **Map-reduce summary**: each chunk returns a summary; if there are several, one extra call merges them.
- **Prompt-injection hygiene**: diff and PR text are explicitly marked as untrusted data in the system prompt.
- **Failure isolation**: a failed chunk is reported, not fatal (exit code 2).
- **Testable seam**: the model sits behind an `LlmClient` interface, so the whole pipeline is unit-tested with a fake client (no API key needed).

## Configuration

`review.config.json` (all optional): `model`, `maxFiles`, `chunkTokens`, `concurrency`, `minSeverity`, `pathFilters`, `instructions`, `pricing`.

- `instructions`: your project's conventions, appended to the system prompt.
- `pathFilters`: gitignore-style globs; `!pattern` excludes.
- `pricing`: `{ "inputPerMTok": 0, "outputPerMTok": 0 }`. Prices change, so none are hardcoded. Set yours to get a cost estimate in the report.
- Model: `--model`, `REVIEW_MODEL`, or config. Check OpenAI's current model list; the default may need updating.

## Evals

`evals/` holds diffs with **seeded bugs** (SQL injection, off-by-one, missing `await`, hardcoded secret + unauthenticated endpoint) plus a **clean refactor** to catch false positives.

```bash
npm run eval                       # score the configured model
npm run eval -- --model <other>    # compare models; results saved to evals/results/
```

Reports recall, precision (approximate: a real, unseeded bug counts against it), false positives on the clean case, and token usage.

| Model | Recall | Precision | Clean-case FPs | Tokens (in/out) |
|-------|--------|-----------|----------------|-----------------|
| _run `npm run eval` and fill in_ | | | | |

## Development

```bash
npm test          # unit tests (node:test via tsx), no network
npm run typecheck
```

## Limitations

- Reviews diffs only; it has no repository context beyond the changed lines.
- Token counts are estimated (~3.5 chars/token), not exact.
- Five eval cases is a starting point. Add cases from real bugs you've seen.
- Expects `git diff` format, not arbitrary `diff -u` output.
