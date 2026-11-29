# FlagDoctor

Check that your code agrees with your [Flagsmith](https://flagsmith.com) feature-flag configuration — and see exactly where it doesn't.

FlagDoctor scans your source code (statically, read-only; it never runs your code), compares the flags it finds with a Flagsmith project and environment, and reports problems with file, line and column. It also maps which files, classes and functions each flag affects.

## Install

Requires Node.js 22.12 or newer.

```bash
npm install -g flagdoctor
flagdoctor --help
```

Or run it without installing: `npx flagdoctor scan --env production`.

## Quick start

```bash
# 1. Sign in to your FlagDoctor dashboard (opens the browser; approve the code shown)
flagdoctor login --api-url https://your-flagdoctor.example.com

# 2. In your repository: create flagdoctor.yaml (guided; picks your Flagsmith project and environments)
cd my-app
flagdoctor init

# 3. Provide your Flagsmith Organisation API token (never written to flagdoctor.yaml)
export FLAGSMITH_TOKEN=...        # PowerShell: $env:FLAGSMITH_TOKEN = "..."

# 4. Scan
flagdoctor scan --env production
```

The report is uploaded to your dashboard automatically after `login`. Without `login`, FlagDoctor works fully offline from the dashboard: it just prints the report.

## Commands

| Command                                          | What it does                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `flagdoctor login [--api-url <url>]`             | Authorize this machine through the browser. Stores a project-scoped credential outside your repo. |
| `flagdoctor whoami`                              | Show the signed-in project.                                                                       |
| `flagdoctor connect <github                      | gitlab>`                                                                                          | Connect GitHub or GitLab in your browser (OAuth). No token to paste. Needs `flagdoctor login`. |
| `flagdoctor init [--ci] [--force]`               | Create `flagdoctor.yaml`. `--ci` writes a starter file without prompts.                           |
| `flagdoctor scan --env <alias>`                  | Scan the repository and report findings.                                                          |
| `flagdoctor graph --env <alias> [--flag <name>]` | Show which files, classes and functions each flag affects.                                        |
| `flagdoctor analyze --env <alias>`               | AI review of the findings and dependency map (needs `GROQ_API_KEY`).                              |

Common options: `--format json` (machine-readable report), `--root <path>` (scan another directory), `-c, --config <path>`, `--ci` (plain output), `--no-sync` (don't upload).

## What it reports

| Rule  | Meaning                                                                         |
| ----- | ------------------------------------------------------------------------------- |
| FD001 | Code references a flag that doesn't exist in the Flagsmith environment (error). |
| FD002 | Code references an archived flag (error).                                       |
| FD004 | A flag's value type doesn't match how the code reads it (warning).              |
| FD006 | A flag name can't be resolved statically — reported, never guessed (info).      |
| FDLLM | AI-suggested hints from `analyze`; low confidence, never fail a build.          |

A disabled flag is not an error. JavaScript/TypeScript and Java are supported (Flagsmith JS and Java SDKs).

## Use in CI

```bash
flagdoctor scan --env production --ci --format json > flagdoctor-report.json
```

Exit codes: `0` clean (warnings/info only), `1` confirmed errors, `2` configuration, credential or API failure, or an incomplete scan.

## Configuration

`flagdoctor.yaml` (created by `init`) holds only non-secret settings:

```yaml
version: 1
repository:
  root: .
  include: []
  exclude: []
flagsmith:
  baseUrl: https://api.flagsmith.com/api/v1
  project: 12345
  environments:
    production: <environment-api-key>
    development: <environment-api-key>
```

Secrets come from the environment only:

| Variable                 | Used for                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `FLAGSMITH_TOKEN`        | Flagsmith Organisation API token (required for `scan`, `graph`, `analyze`).                  |
| `GROQ_API_KEY`           | Optional, enables `analyze`. Only findings and the dependency map are sent — no source code. |
| `FLAGDOCTOR_API_URL`     | Dashboard server to sync with (alternative to `login --api-url`).                            |
| `FLAGDOCTOR_NO_SPLASH=1` | Turn off the welcome animation.                                                              |

A `.env` file in the working directory is also read.

## Privacy and safety

- Scans are static and read-only; repository code is never executed.
- Tokens are never printed, logged, or written to `flagdoctor.yaml`.
- Nothing in Flagsmith is modified.
