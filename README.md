# FlagDoctor

**Does my code agree with the feature-flag configuration in this Flagsmith environment, and can I show exactly where it doesn't?**

FlagDoctor statically scans your source code for [Flagsmith](https://flagsmith.com) flag references, compares them with a Flagsmith project and environment, and reports discrepancies with file, line and column. It also maps which files, classes and functions each flag affects, and ships a dashboard (**FlagRadar**) to explore that map.

- **CLI** (`flagdoctor` on [npm](https://www.npmjs.com/package/flagdoctor)): `login`, `init`, `scan`, `graph`, `analyze`.
- **Dashboard + API**: scan history, results, flag dependency map, environment comparison, repositories, AI analysis. Runs on Cloudflare (free tier) with Neon Postgres, or locally.
- **One engine**: the CLI, the API and CI all call the same `@flagdoctor/core` diagnostics. Scanning is read-only and never executes your code; nothing in Flagsmith is ever modified.

## What it finds

| Rule  | Meaning                                                                                      | Severity |
| ----- | -------------------------------------------------------------------------------------------- | -------- |
| FD001 | Code references a flag that does not exist in the environment (with a close-name suggestion) | error    |
| FD002 | Code references an archived flag                                                             | error    |
| FD004 | The value type configured in Flagsmith is incompatible with how the code reads it            | warning  |
| FD006 | The flag name is dynamic and cannot be resolved statically (never guessed)                   | info     |
| FDLLM | AI-suggested hints from `analyze`; low confidence, capped at warning, never fail a build     | warning  |

A disabled flag is not an error. Planned: FD003 stale flags, FD005 environment drift policy, FD007 targeting tests. Supported languages: JavaScript/TypeScript (Flagsmith JS SDK: `hasFeature`, `getValue`) and Java (`Flags.isFeatureEnabled`, `getFeatureValue`, `getFlag`).

## How it works

```text
source code ──► keyword prefilter ──► Tree-sitter AST extractors ──► FlagReference[]  ┐
                                                                                     ├─► rules (FD001…) ─► findings
Flagsmith Admin API ──► adapter (pagination, retry) ──► FlagSnapshot (per environment) ┘        │
                                                                                                 ▼
                  call graph + layer classification ─► flag dependency map ─► CLI tree · FlagRadar · AI analysis
```

1. A cheap text prefilter skips irrelevant files; Tree-sitter ASTs are the only source of high-confidence references. Literals and safe same-file constants resolve to names; everything else is marked unresolved.
2. The Flagsmith adapter fetches the project's features and the selected environment's feature states and normalizes them into an internal snapshot.
3. Deterministic rules compare references with the snapshot. A failed or partial snapshot yields exit code `2` and no findings, so absence of data is never reported as "missing flag".
4. A call graph classifies each flag's impact by layer (controller, service, model, …) so a flag configured in the wrong place stands out.

## How FlagDoctor uses Flagsmith

FlagDoctor talks to the **Flagsmith Admin (Management) API**, never to the client-side SDK API.

| Purpose                                                       | Request (all `GET`)                                  |
| ------------------------------------------------------------- | ---------------------------------------------------- |
| List projects (used by `init` and the dashboard onboarding)   | `/projects/`                                         |
| List a project's environments                                 | `/environments/?project=<id>`                        |
| Read every feature (name, type, archived, default state)      | `/projects/<id>/features/?page_size=100` (paginated) |
| Read an environment's feature states (enabled flag and value) | `/environments/<environment api key>/featurestates/` |

- **Credential:** the **Organisation API token** (Flagsmith → Organisation Settings → API Keys), sent as `Authorization: Api-Key <token>`. It is a secret and is **not** the client-side environment key.
  - CLI: read from the `FLAGSMITH_TOKEN` environment variable (or a git-ignored `.env`). Never written to `flagdoctor.yaml`, printed or logged; error messages are redacted.
  - Dashboard: entered once in onboarding and stored AES-256-GCM encrypted on the server. It is never sent to the browser.
- **Base URL:** `https://api.flagsmith.com/api/v1` by default; set `flagsmith.baseUrl` (or `FLAGSMITH_BASE_URL`) for self-hosted Flagsmith.
- **Environments:** `flagdoctor.yaml` maps your own aliases to Flagsmith environment API keys (`production: ser.xxx`). `--env production` resolves through that map; branch names are never assumed to equal environments.
- **Normalization:** only each environment's default state is used (identity and segment overrides are ignored). Types come from the stored value (boolean, number, string). Archived features keep their flag so FD002 can fire.
- **Reliability:** pagination, retries with exponential backoff and rate-limit (429) handling live in the adapter, not in the CLI or UI.
- **Read-only:** scans only issue `GET` requests. The one exception is the optional demo helper `seed.bat`, which creates sample flags (see below); it is not part of FlagDoctor itself.

## Setup

### 1. Prerequisites

- Node.js 22.12 or newer.
- A Flagsmith account (hosted or self-hosted) with at least one project and environment.

### 2. Prepare Flagsmith

1. Create a project and environments (for example `development` and `production`), or use existing ones.
2. Note the **project id** (Flagsmith project settings, or the number in the dashboard URL).
3. Create an **Organisation API token**: Organisation Settings → API Keys.
4. Note each environment's **API key** (Environment settings → General). You map aliases to these in `flagdoctor.yaml`; `flagdoctor init` can pick them for you.

### 3. Use the CLI

```bash
npm install -g flagdoctor
cd my-app
export FLAGSMITH_TOKEN=...        # PowerShell: $env:FLAGSMITH_TOKEN = "..."
flagdoctor init                   # guided: choose the project, map environment aliases (no secrets written)
flagdoctor scan --env production
flagdoctor graph --env production # which files/classes/functions each flag affects
```

This is fully local: no dashboard needed. Add `--format json` for a machine-readable report and `--ci` for plain output. Exit codes: `0` clean (warnings/info only), `1` confirmed errors, `2` configuration, credential or API failure, or an incomplete scan. The full command reference is in [packages/cli/README.md](packages/cli/README.md).

### 4. Use the dashboard (optional)

The dashboard stores scans, draws FlagRadar and compares environments.

1. Open your deployment (or `http://localhost:5173` locally), sign up, and complete onboarding: connect Flagsmith (organisation token + project), then optionally connect GitHub or GitLab.
2. Authorize the CLI: `flagdoctor login --api-url https://<your-deployment>` (omit `--api-url` for a local API on `localhost:3001`). Approve the device code in the browser.
3. Every `scan`, `graph` and `analyze` after login uploads its report (a failed upload never changes the exit code; use `--no-sync` to skip). Open **Scan History**, **FlagRadar** and **Environment Comparison**; scan two environments to compare them.
   When logged in, `flagdoctor init` (choosing a GitHub or GitLab repository) and `flagdoctor connect github|gitlab` open your browser for OAuth consent instead of asking for a personal access token; the repository is then picked from a list and cloned using that connection. The server needs `GITHUB_CLIENT_ID/SECRET` (or the GitLab pair) configured.
4. **Analyze with AI** (scan results and FlagRadar) and `flagdoctor analyze` send only the findings and dependency map (no source code or tokens) to a Qwen model on Groq. Set `GROQ_API_KEY` (and optionally `GROQ_MODEL`, default `qwen/qwen3.8-27b`) on the server or in the CLI environment.

Self-hosting on Cloudflare's free plan (one Worker for web and API, Neon Postgres): see [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md). Server-side scans of local or git codebases need the Node API (`npm run api:dev`), which you can host on Render with [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md) (includes automatic cleanup of old clones at 90% disk); on the Worker the CLI does the scanning.

### 5. Try it with the demo project

The repository includes a sample Spring Boot service in `repos/intquo-server-springboot` whose code references several flags.

```bash
# .env must contain FLAGSMITH_TOKEN; edit PROJECT at the top of seed.bat to your project id
seed.bat                          # Windows; creates the demo flags in your Flagsmith project
```

`seed.bat` creates nine flags. Six are enabled everywhere (`new_user_onboarding`, `signup_rate_limit`, `question_search_v2`, `signup_max_attempts`, `question_page_size`, `welcome_banner_text`). Three rollout flags are created **disabled** (`ai_answer_enabled`, `interview_create_beta`, `interview_review_v2`). It deliberately omits three misspelled names that the sample code references so FD001 has something to find.

To produce differences between environments, open the **production** environment in Flagsmith and turn the three rollout flags on, then change `question_page_size` from 20 to 50. Then:

```bash
flagdoctor scan --env development --root repos/intquo-server-springboot
flagdoctor scan --env production --root repos/intquo-server-springboot
```

Open **Environment Comparison** in the dashboard to see the development/production differences, and **FlagRadar** for the dependency map.

## Configuration reference

`flagdoctor.yaml` (non-secret; secret-looking keys are rejected):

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

| Variable                                                      | Where   | Purpose                                                        |
| ------------------------------------------------------------- | ------- | -------------------------------------------------------------- |
| `FLAGSMITH_TOKEN`                                             | CLI     | Flagsmith Organisation API token (secret)                      |
| `FLAGSMITH_BASE_URL`                                          | CLI/API | Flagsmith Admin API base URL (self-hosted)                     |
| `GROQ_API_KEY`, `GROQ_MODEL`                                  | CLI/API | AI analysis                                                    |
| `FLAGDOCTOR_API_URL`                                          | CLI     | Dashboard API to sync with (or `login --api-url`)              |
| `FLAGDOCTOR_WEB_URL`                                          | CLI     | Dashboard URL for the link printed after sync (local dev only) |
| `FLAGDOCTOR_NO_SPLASH=1`                                      | CLI     | Disable the welcome animation                                  |
| `DATABASE_URL`, `SESSION_SECRET`, `CREDENTIAL_ENCRYPTION_KEY` | API     | Postgres, session signing, AES-GCM key for stored tokens       |
| `WEB_ORIGIN`, `API_PUBLIC_URL`                                | API     | Public URLs (cookies, OAuth callbacks)                         |
| `GITHUB_CLIENT_ID/SECRET`, `GITLAB_CLIENT_ID/SECRET`          | API     | Optional OAuth sign-in and repository access                   |

See `.env.example` for the full list. Never commit `.env` or put tokens in source files.

## Architecture

```text
packages/
├── shared-types/   Zod schemas and TypeScript contracts
├── core/           scanner, Flagsmith adapter, rules, call graph, reporters, Groq client
├── cli/            Commander + Ink CLI (published as `flagdoctor`)
├── api/            Hono API: Node server or Cloudflare Worker, Postgres (Neon)
└── web/            React + Vite dashboard (landing page, FlagRadar, scans, comparison, settings)
```

The API exposes `/api/v1/*`: CLI endpoints use a bearer credential (`POST /cli/scans`, `GET`/`PUT /cli/project-config`), web endpoints use a session cookie plus CSRF token (scans, dependencies, codebases, Flagsmith connection, OAuth, summary). See `docs/ARCHITECTURE.md`.

## For contributors

```bash
npm install
npm run build        # TypeScript project references
npm run typecheck
npm run lint
npm test             # vitest (use --maxWorkers=2 on low-memory machines)
npm run format:check
```

Inside the repository the CLI runs as `npm run flagdoctor -- <command>`. Local stack: `npm run api:migrate`, `npm run api:dev`, `npm run web:dev`. Cloudflare: `npm run cf:deploy`. npm package: `npm run build:cli-package`. Windows helpers: `setup.bat` (install and guided `init`), `run.bat` (build and run the CLI), `seed.bat` (demo flags). All coding agents must follow `AGENTS.md` and `CLAUDE.md`.

Project documents: `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/DEPLOY_CLOUDFLARE.md`, `docs/MANUAL_SMOKE_TEST.md`, `docs/VIDEO_SCRIPT.md`, `docs/phases/`.

## Security

Flagsmith Organisation API tokens are secrets: local or server-side only, never committed, logged or exposed to browser code, and different from the client-side environment key. Scans are static and read-only, never run repository code, and never modify Flagsmith. Stored provider and Flagsmith tokens are encrypted at rest. AI findings can never fail a build.
