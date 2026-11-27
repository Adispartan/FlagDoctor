# FlagDoctor

**FlagDoctor** is a developer tool for diagnosing inconsistencies between feature-flag references in source code and the configuration available in Flagsmith.

It scans repositories, obtains a normalized Flagsmith configuration snapshot, runs deterministic diagnostics, and presents findings through a CLI, CI output and a dashboard. Its companion visualization module, **FlagRadar**, shows the relationship between repositories, files, flags and environments.

## Product question

> Does my code agree with the feature-flag configuration in this environment, and can I prove where it doesn't?

## Planned capabilities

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

- `packages/core` — framework-independent scanning, Flagsmith adapter, snapshot normalization, rules, graph building and reporters (planned).
- `packages/shared-types` — shared Zod schemas and TypeScript contracts.
- `packages/cli` — local developer CLI built with Commander and Ink (planned).
- `packages/api` — Fastify server, persistence and background scan orchestration (planned).
- `packages/web` — React + TypeScript dashboard (planned).

The CLI, dashboard and CI must share the same core engine. See `docs/ARCHITECTURE.md`.

## Development status

Phase 0 (Project Foundation) is complete: the npm workspace, strict shared TypeScript configuration, thin package scaffolds, foundational shared contracts, quality tooling and safe environment conventions are in place. See `docs/ROADMAP.md` and `docs/phases/PHASE_0_FOUNDATION.md`.

Phase 1A (local source provider + Flagsmith snapshot foundation) is complete: `@flagdoctor/core` provides a read-only `LocalProvider` and a Flagsmith Management API adapter that returns normalized snapshots.

Phase 1B (static scanner) is complete: `@flagdoctor/core` exposes `scanSources()`, a keyword prefilter plus Tree-sitter AST extractors for JavaScript/TypeScript and Java, producing canonical `FlagReference` records. Diagnostic rules, CLI commands and dashboard features remain out of scope until Phase 1C.

## Prerequisites

- Node.js 22.12 or newer (validated on Node.js 24).
- npm 10 or newer (validated on npm 11). npm ships with Node.js; no global package-manager tooling is required.

## Local development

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

Individual packages also expose `build` and `typecheck` scripts, for example `npm run build --workspace @flagdoctor/core`. All agents must also follow `AGENTS.md`, which documents the mandatory Git commit and push workflow.

There is nothing to configure before running the checks. Copy `.env.example` to `.env` only if you need to supply future local credentials; never commit `.env` or put real tokens in source files.

## Workspace layout

```text
packages/
├── core/           # @flagdoctor/core — framework-independent engine (placeholder)
├── shared-types/   # @flagdoctor/shared-types — foundational schemas/types
├── cli/            # @flagdoctor/cli — CLI scaffold (placeholder)
├── api/            # @flagdoctor/api — server scaffold (placeholder)
└── web/            # @flagdoctor/web — dashboard scaffold (placeholder)
```

Each package retains its Phase 0 smoke test. Framework dependencies (React, Fastify, Commander, Ink) and product modules are intentionally deferred to the phases that need them.

## Phase 1A foundation

- `LocalProvider` lists stable, POSIX-relative source files; it respects root and nested `.gitignore` files, include/exclude patterns, file-size/file-count limits and never follows symlinks or executes repository code.
- `FlagsmithAdapter` reads only Management API GET routes (`/projects/`, `/environments/`, `/projects/{id}/features/`, `/environments/{api_key}/featurestates/`) and normalizes them into `FlagSnapshot`.
- `flagdoctor.yaml` accepts only `repository.root/include/exclude` and `flagsmith.baseUrl/project/environment`. Secret-looking keys are rejected; supply the Organisation API token through `FLAGSMITH_TOKEN` in the environment only.
- Raw API DTOs stay private to the adapter. Errors are typed and token values are redacted from messages and serialized errors.

## Phase 1B scanner

- `scanSources({ provider })` lists files through a `SourceProvider`, skips irrelevant files with a text prefilter, then uses Tree-sitter AST extractors as the only source of flag references.
- Supported calls: Flagsmith JS `hasFeature`/`getValue` and Java `Flags.isFeatureEnabled`/`getFeatureValue`/`getFlag`. Only calls on verified SDK receivers are accepted; wrappers can be registered explicitly.
- Literal and same-file scope-safe constants resolve to names; anything else becomes `flagName: null`, `resolution: 'dynamic'`.
- `FlagReference` is the canonical shared contract in `@flagdoctor/shared-types`. Parse/read errors become per-file `ScanDiagnostic` entries and never abort the rest of the scan.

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
- `docs/phases/PHASE_1_CLI_MVP.md` — Phase 1 CLI MVP specification.
- `prompts/` — phase implementation prompts (1A complete; 1B and 1C planned).
