# FlagDoctor

**FlagDoctor** is a developer tool for diagnosing inconsistencies between feature-flag references in source code and the configuration available in Flagsmith.

It scans repositories, obtains a normalized Flagsmith configuration snapshot, runs deterministic diagnostics, and presents findings through a CLI, CI output and a dashboard. Its companion visualization module, **FlagRadar**, shows the relationship between repositories, files, flags and environments.

## Product question

> Does my code agree with the feature-flag configuration in this environment, and can I prove where it doesn't?

## Install and use

```bash
npm install -g flagdoctor            # Node.js 22.12+
flagdoctor login --api-url https://your-flagdoctor.example.com
cd my-app && flagdoctor init         # creates flagdoctor.yaml
export FLAGSMITH_TOKEN=...           # Flagsmith Organisation API token (PowerShell: $env:FLAGSMITH_TOKEN = "...")
flagdoctor scan --env production     # report appears in the dashboard after login
```

Other commands: `flagdoctor graph --env production` (which files, classes and functions each flag affects), `flagdoctor analyze --env production` (AI review, needs `GROQ_API_KEY`), `--format json` for machine-readable output, `--ci` for plain output. Exit codes: `0` clean, `1` confirmed errors, `2` configuration/credential/API failure or incomplete scan.

Full command reference, rules, configuration and CI usage: [packages/cli/README.md](packages/cli/README.md) (also shown on [npm](https://www.npmjs.com/package/flagdoctor)). Hosting your own dashboard: [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md).

## Capabilities

- Find code references to Flagsmith feature flags and remote configuration values.
- Report references missing from the selected Flagsmith project/environment.
- Detect references to archived flags and statically identifiable type mismatches.
- Identify unresolved/dynamic references without guessing.
- Compare flag presence and values across explicitly mapped environments.
- Identify possible stale flags, with clear warnings about incomplete repository coverage.
- Produce terminal, JSON and SARIF reports.
- Visualize repository → file → flag → environment relationships.
- Later integrate with GitHub/GitLab and CI pull-request checks.

## Architecture at a glance

- `packages/core` — framework-independent scanning, Flagsmith adapter, snapshot normalization, diagnostic rules and reporters.
- `packages/shared-types` — shared Zod schemas and TypeScript contracts.
- `packages/cli` — local developer CLI built with Commander and Ink (`login`, `init`, `scan`, `graph`, `analyze`).
- `packages/api` — Hono API (Node or Cloudflare Worker) with Postgres persistence.
- `packages/web` — React + TypeScript dashboard.

The CLI, dashboard and CI must share the same core engine. See `docs/ARCHITECTURE.md`.

---

# For contributors

Everything below is about developing FlagDoctor itself.

## Development status

Phase 0 (Project Foundation) is complete: the npm workspace, strict shared TypeScript configuration, thin package scaffolds, foundational shared contracts, quality tooling and safe environment conventions are in place. See `docs/ROADMAP.md` and `docs/phases/PHASE_0_FOUNDATION.md`.

Phase 1A (local source provider + Flagsmith snapshot foundation) is complete: `@flagdoctor/core` provides a read-only `LocalProvider` and a Flagsmith Management API adapter that returns normalized snapshots.

Phase 1B (static scanner) is complete: `@flagdoctor/core` exposes `scanSources()`, a keyword prefilter plus Tree-sitter AST extractors for JavaScript/TypeScript and Java, producing canonical `FlagReference` records.

Phase 1C (Diagnostic rules, CLI and reports) is complete: `flagdoctor init` and `flagdoctor scan` are available; FD001, FD002, FD004 and FD006 are evaluated deterministically in core; terminal and JSON reporters consume the same `Finding[]` data. Dashboard, server, persistence and later-phase rules remain out of scope.

Every scan also builds a flag dependency map — the files, classes and functions each flag affects — independent of whether a finding was raised. `flagdoctor graph` visualizes it in the terminal (or as JSON); the web dashboard's **Flag Dependencies** page (`/dependencies`) visualizes the same data from an imported report. `flagdoctor analyze` compiles the dependency map and findings into a compact context and sends it to an LLM via Groq to look for misconfigurations a deterministic rule cannot catch; its findings come back tagged `FDLLM` and merge into the same report.

## Prerequisites

- Node.js 22.12 or newer (validated on Node.js 24).
- npm 10 or newer (validated on npm 11). npm ships with Node.js; no global package-manager tooling is required.

## Local development

Inside this repository the CLI runs from the build output as `npm run flagdoctor -- <command>` instead of the installed `flagdoctor` command.

Run these commands from the repository root:

```bash
npm install       # install all workspace dependencies
npm run build     # build every package via TypeScript project references
npm run typecheck # typecheck every package without emitting files
npm run lint      # lint TypeScript sources with ESLint
npm run test      # run all Vitest smoke tests
npm run format:check # check formatting with Prettier
npm run format    # apply Prettier formatting
npm run clean     # remove build outputs
```

Use the CLI from the repository root after `npm run build`:

```bash
npm run flagdoctor -- init
npm run flagdoctor -- scan --env development
npm run flagdoctor -- scan --env production
npm run flagdoctor -- scan --env production --format json

# Which files, classes and functions each flag affects (ASCII tree, or --format json)
npm run flagdoctor -- graph --env production
npm run flagdoctor -- graph --env production --flag some_flag_name

# Ask an LLM (Groq) to review the dependency map + findings for misconfigurations
# Requires GROQ_API_KEY in the environment or .env; see .env.example.
npm run flagdoctor -- analyze --env production
```

The `FLAGSMITH_TOKEN` environment variable is required for `scan`; `init` never writes it to `flagdoctor.yaml`. Exit codes: `0` clean completed scan with warning/info only, `1` confirmed errors in a completed scan, `2` configuration/credential/API failure or incomplete (`partial`) source analysis. See `docs/MANUAL_SMOKE_TEST.md` for an optional real-account check.

### CLI, API and dashboard stay in sync

Run the API (`npm run api:migrate`, then `npm run api:dev`) and the web app (`npm run web:dev`), then:

```bash
npm run flagdoctor -- login                  # approve this device in the browser (project-scoped credential)
npm run flagdoctor -- init                   # prefills flagdoctor.yaml from the project and saves its environment aliases
npm run flagdoctor -- scan --env production  # report is uploaded; the dashboard shows it
npm run flagdoctor -- graph --env production # flag dependency map is uploaded too
npm run flagdoctor -- analyze --env production
npm run flagdoctor -- scan --env production --no-sync   # skip the upload
```

- **Sync is best effort.** A failed upload is reported on stderr and never changes the exit code or stdout (so `--format json` pipes stay valid). Without `flagdoctor login` nothing is uploaded.
- **Terminal UI.** In an interactive terminal the CLI renders with Ink: spinners, coloured finding and dependency-tree screens, the login code screen. In CI, pipes, `--ci`, `--format json` and tests it prints the same plain text as before. The guided `init` prompts are still line-based. `login`, `init` and a bare `flagdoctor` open with a short animated welcome screen (set `FLAGDOCTOR_NO_SPLASH=1` to turn it off); it never plays in CI, pipes or `--format json`.
- **AI analysis (Qwen on Groq).** Set `GROQ_API_KEY` (and optionally `GROQ_MODEL`, default `qwen/qwen3.8-27b`) in `.env`. `flagdoctor analyze --env <name>` sends the scan's findings and flag dependency map (no source code, snippets or tokens) to the model and prints its review; the web app's **Analyze with AI** button (scan results and FlagRadar pages) does the same from the server, which is the only place the key is read. Either way the result is stored as a new `analyze` scan with a summary and `FDLLM` findings. AI findings are low-confidence hints: they are capped at `warning` and can never change the exit code.
- **What is stored.** Each upload is one row in `scans` (summary columns plus the full report as JSONB: findings, diagnostics and the flag dependency map). Tokens and source snippets are never included.
- **Web pages read the API.** Dashboard, Scan History, Scan Results (with delete), FlagRadar (the flag dependency graph and list; `/dependencies` redirects there), Environment Comparison, Repositories and Settings load from the active project. New Scan can import a report file or run a scan on the server against a saved local codebase (`FLAGDOCTOR_SCAN_ROOT` bounds which directories the API may read; the Flagsmith token stays server-side).

| Who                  | Endpoint                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CLI (bearer)         | `POST /api/v1/cli/scans`, `GET`/`PUT /api/v1/cli/project-config`                                                                                                               |
| Web (session + CSRF) | `GET /api/v1/workspaces/:w/projects/:p/scans`, `GET`/`DELETE .../scans/:id`, `POST .../scans/import`, `POST .../scans/run`, `GET .../dependencies`, `DELETE .../codebases/:id` |

Optional variables: `FLAGDOCTOR_API_URL` (default `http://localhost:3001`) and `FLAGDOCTOR_WEB_URL` (default `http://localhost:5173`, used for the dashboard link printed after a sync).

### Guided setup (Windows)

`setup.bat` installs all workspace dependencies, creates a blank `.env` from `.env.example` (if absent), then runs the guided `init` wizard. `run.bat` builds every package and starts the CLI; pass arguments through, e.g. `run.bat scan --env development`.

In an interactive terminal, `run.bat init` asks for:

- repository source — local path, or GitHub/GitLab (base URL and optional personal access token, defaulting to `https://github.com` / `https://gitlab.com`); a remote repository is cloned into a local folder with `git clone --depth 1`, then scanned locally. No remote source provider is implemented and no repository code is executed.
- Flagsmith Management API base URL and Organisation API token — the token is masked while typing and saved only to the local, gitignored `.env`, never to `flagdoctor.yaml`; a git PAT is used only in memory for the import.
- optional live sync — reads projects and environments through read-only Admin API GET requests so you can pick a project and map environment aliases; if sync fails, you can enter the project and mapping manually.
- include/exclude globs.

For CI or scripted use, `run.bat init --ci` (or a non-TTY session) writes the safe starter config without prompts. `scan` also loads `.env` from the workspace so a saved token is available on Node 22 as well as Node 24.

Individual packages also expose `build` and `typecheck` scripts, for example `npm run build --workspace @flagdoctor/core`. All agents must also follow `AGENTS.md`, which documents the mandatory Git commit and push workflow.

The cinematic homepage lives in `packages/web` (React + Vite). Run `npm run web:dev` for local development or `npm run web:build` to produce the static site in `packages/web/site-dist/` (ignored by Git). The existing `@flagdoctor/web` library entry point and its smoke test are unchanged.

There is nothing to configure before running the checks. Copy `.env.example` to `.env` only if you need to supply future local credentials; never commit `.env` or put real tokens in source files.

## Workspace layout

```text
packages/
├── core/           # @flagdoctor/core — scanner, adapter, rules and reporters
├── shared-types/   # @flagdoctor/shared-types — canonical schemas/types
├── cli/            # @flagdoctor/cli — Commander + Ink CLI
├── api/            # @flagdoctor/api — placeholder (Phase 2)
└── web/            # @flagdoctor/web — placeholder (Phase 2)
```

All packages retain their Phase 0 smoke tests. `api` and `web` remain placeholders; no dashboard or server features are implemented.

## Phase 1A foundation

- `LocalProvider` lists stable, POSIX-relative source files; it respects root and nested `.gitignore` files, include/exclude patterns, file-size/file-count limits and never follows symlinks or executes repository code.
- `FlagsmithAdapter` reads only Management API GET routes (`/projects/`, `/environments/`, `/projects/{id}/features/`, `/environments/{api_key}/featurestates/`) and normalizes them into `FlagSnapshot`.
- `flagdoctor.yaml` accepts only `repository.root/include/exclude` and `flagsmith.baseUrl/project` plus an explicit `flagsmith.environments` alias map (or a single `environment`). Secret-looking keys are rejected; supply the Organisation API token through `FLAGSMITH_TOKEN` in the environment only.
- Raw API DTOs stay private to the adapter. Errors are typed and token values are redacted from messages and serialized errors.

## Phase 1B scanner

- `scanSources({ provider })` lists files through a `SourceProvider`, skips irrelevant files with a text prefilter, then uses Tree-sitter AST extractors as the only source of flag references.
- Supported calls: Flagsmith JS `hasFeature`/`getValue` and Java `Flags.isFeatureEnabled`/`getFeatureValue`/`getFlag`. Only calls on verified SDK receivers are accepted; wrappers can be registered explicitly.
- Literal and same-file scope-safe constants resolve to names; anything else becomes `flagName: null`, `resolution: 'dynamic'`.
- `FlagReference` is the canonical shared contract in `@flagdoctor/shared-types`. Parse/read errors become per-file `ScanDiagnostic` entries and never abort the rest of the scan.

## Phase 1C diagnostics and CLI

- `evaluateFindings()` applies FD001 (missing flag, high-confidence error with close-name suggestion), FD002 (archived reference, error), FD004 (demonstrably incompatible value type, warning) and FD006 (dynamic reference, info). Disabled flags are never errors.
- FD004 is SDK-aware: it is evaluated only for the verified pairs `flagsmith-js-client + getValue` and `flagsmith-java-client + getFeatureValue`. Enabled-state checks (`hasFeature`, `isFeatureEnabled`), object-returning `getFlag`, registered wrappers and unknown SDK/method pairs never produce type-mismatch findings; wrapper configs cannot claim a reserved built-in SDK identity.
- A failed, partial or malformed snapshot produces exit code `2` with **no** rule findings, so missing-flag findings cannot be inferred from absent data.
- Source parse/read errors mark the report `status: "partial"` (preserving diagnostics) and return exit code `2`; a clean completed scan is required for exit code `0`.
- `--env` selects a configured environment alias and resolves it through `flagsmith.environments`; branch names are never assumed to equal Flagsmith environments.
- `formatJsonReport()` and `formatTerminalReport()` both consume the same schema-validated `ScanReport`/`Finding[]`; JSON is versioned (`schemaVersion: 1`) and includes stable finding IDs.
- `--ci`, JSON output and non-TTY execution never prompt; Ink is used only for interactive TTY terminal output.

## Security note

Flagsmith Organisation API tokens are secrets. They must remain server-side/local-only, must never be committed or logged, and must never be exposed to browser code. FlagDoctor starts read-only and must never modify remote Flagsmith configuration as part of a scan. The client-side environment key is a different credential from the Organisation API token.

## Documentation

- `AGENTS.md` — persistent rules for all coding agents, including the mandatory Git workflow.
- `CLAUDE.md` — persistent instructions for Claude Code.
- `docs/PRODUCT_SPEC.md` — product and diagnostic requirements.
- `docs/ARCHITECTURE.md` — architecture and package responsibilities.
- `docs/ROADMAP.md` — delivery phases.
- `docs/DECISIONS.md` — important engineering decisions.
- `docs/phases/PHASE_0_FOUNDATION.md` — Phase 0 acceptance criteria.
- `docs/MANUAL_SMOKE_TEST.md` — optional real-Flagsmith-account smoke test (no tokens included).
- `docs/phases/PHASE_1_CLI_MVP.md` — Phase 1 CLI MVP specification.
- `prompts/` — phase implementation prompts (1A complete; 1B and 1C planned).
