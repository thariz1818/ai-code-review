# AI Code Review CLI

An AI-powered command-line tool that reviews Git diffs and identifies potential bugs, security vulnerabilities, and code-quality issues using a Large Language Model (LLM).

It produces **structured, line-anchored findings** with severity levels, explanations, and suggested fixes.

Built with TypeScript, Node.js, the OpenAI SDK, and Ollama-compatible local models.

## 🌐 Live Project Website

Explore the interactive project showcase:

**[View AI Code Review CLI Website](https://thariz-ai-code-review.netlify.app/)**

Explore the interactive Git diff playground, finding validation demonstration, project architecture and real CLI execution.

## Features

- **AI-powered code reviews:** Detects potential bugs, security issues, and incorrect asynchronous operations.
- **Structured findings:** Returns JSON findings with file paths, line numbers, severity, category, explanations, and suggestions.
- **Git integration:** Reviews staged changes, branch differences, or supplied diffs.
- **Diff parsing:** Handles multiple files, renames, binary files, and unified diff edge cases.
- **Token-budgeted chunking:** Splits large diffs into manageable chunks before sending them to the model.
- **Finding validation:** Rejects findings that point outside the changed lines.
- **Duplicate filtering:** Deduplicates and sorts findings by severity.
- **Configurable reviews:** Supports project-specific instructions, severity filtering, and path filters.
- **Evaluation suite:** Measures detection recall, precision, false positives, and token usage.
- **Local model support:** Can run against Ollama through its OpenAI-compatible API.

## Example usage

```bash
# Review the current branch against the base branch
ai-review

# Review staged changes
ai-review --staged

# Review a Git diff from standard input
git diff HEAD~3 | ai-review --stdin

# Preview files, chunks, and estimated tokens
ai-review --dry-run

# Fail if high or critical findings are detected
ai-review --fail-on high
```

## Architecture

```text
             Git Diff
                 |
                 v
           Diff Parser
                 |
                 v
           Path Filters
                 |
                 v
          Diff Chunking
                 |
                 v
          LLM Review Calls
                 |
                 v
        Structured Findings
                 |
                 v
       Validate Line Anchors
                 |
                 v
        Deduplicate & Sort
                 |
                 v
          Review Report
```

For large reviews, multiple chunks can be processed independently. Their summaries are combined into a final review summary.

## Tech stack

- TypeScript
- Node.js
- OpenAI SDK
- Ollama / OpenAI-compatible model APIs
- Git
- JSON Schema structured outputs
- Node.js test runner and tsx

## Installation

**Requirements**

- Node.js 20.12 or later
- Git
- An OpenAI-compatible LLM API, or Ollama for local inference

Clone the repository and install dependencies:

```bash
git clone https://github.com/thariz1818/ai-code-review.git
cd ai-code-review

npm install
npm run build
npm link
```

## Model configuration

The CLI supports an OpenAI-compatible API endpoint.

### Option 1: Run locally with Ollama

Install Ollama and pull a model:

```bash
ollama pull qwen2.5-coder:7b
```

Create a `.env` file in the project root:

```env
OPENAI_API_KEY=ollama
OPENAI_BASE_URL=http://localhost:11434/v1
REVIEW_MODEL=qwen2.5-coder:7b
```

Ollama runs inference locally, so model inference does not require OpenAI API billing.

### Option 2: Use an OpenAI-compatible API

Configure your API key, endpoint, and model:

```env
OPENAI_API_KEY=your-api-key
OPENAI_BASE_URL=your-api-base-url
REVIEW_MODEL=your-model-name
```

Keep `.env` private. Never commit API keys or credentials.

## Configuration

The project supports `review.config.json`.

Available configuration options include:

- `model` – model used for reviews
- `maxFiles` – maximum files to review
- `chunkTokens` – token budget per chunk
- `concurrency` – number of parallel review requests
- `minSeverity` – minimum finding severity
- `pathFilters` – include and exclude file patterns
- `instructions` – additional project-specific review instructions
- `pricing` – optional token pricing for cost estimates

CLI arguments and environment variables can also configure review behavior.

## Evaluation

The project includes an evaluation suite containing six test cases:

| Evaluation case | Purpose |
|---|---|
| SQL injection | Detect unsafe SQL queries |
| Off-by-one | Detect pagination indexing errors |
| Missing await | Detect missing asynchronous handling |
| Secret and no auth | Detect hardcoded credentials and missing access control |
| Clean refactor | Check for false positives |
| Payment update | Evaluate asynchronous handling in payment-related code |

Run the evaluation:

```bash
npm run eval
```

Use a different model:

```bash
npm run eval -- --model <model-name>
```

### Latest evaluation result

Model: `qwen2.5-coder:7b`

| Metric | Result |
|---|---:|
| Recall | 67% |
| Precision | 80% |
| Clean-case false positives | 0 |
| Input tokens | 10,743 |
| Output tokens | 991 |

The model detected 4 of 6 expected findings in this evaluation run.

These results are an initial benchmark from a small evaluation dataset, not a guarantee of detection accuracy. LLM outputs can vary between runs.

## Development and testing

Run the automated tests:

```bash
npm test
```

Run TypeScript type checking:

```bash
npm run typecheck
```

Build the project:

```bash
npm run build
```

**Current validation:** 24 automated tests passing, TypeScript type checking successful, and production build successful.

## Limitations and future improvements

- Reviews Git diffs rather than performing a complete repository-wide analysis.
- Has limited context about code outside changed lines.
- LLM findings can include false positives or miss real issues.
- Token usage is estimated and may differ from provider-reported usage.
- The evaluation dataset currently contains only six cases.
- Further testing against larger real-world repositories is needed.

Potential future improvements:

- Expand the evaluation dataset with realistic bugs.
- Improve detection accuracy and reduce false positives.
- Add support for more languages and repository context.
- Improve CI/CD integration.
- Benchmark different models systematically.

## Project status

This project is a **working portfolio prototype** demonstrating LLM integration, automated code review, Git diff processing, structured output validation, and evaluation-driven development.

It is intended as an additional review assistant, not a replacement for human code review, static analysis, or security testing.
