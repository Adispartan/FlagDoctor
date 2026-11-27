# FlagDoctor — Claude Code Instructions

## 1. Project purpose

FlagDoctor is a developer tool that compares feature-flag references found in application source code with the configuration available in a selected Flagsmith project and environment. It reports actionable discrepancies with source locations and confidence levels. It also builds a code-to-flag dependency model that powers the dashboard visualizations.

The core question is:

> Does my code agree with the feature-flag configuration in this Flagsmith environment, and can I show exactly where it does not?

FlagDoctor is not a replacement for the Flagsmith dashboard and must not silently change Flagsmith configuration.

All coding agents must also follow `AGENTS.md` at the repository root, which includes the mandatory Git commit and push workflow for every task.

## 2. Source-of-truth documents

Read these before making architectural or product decisions:

1. `docs/PRODUCT_SPEC.md` — problem, intended users, findings, scope and product behaviour.
2. `docs/ARCHITECTURE.md` — target architecture and package boundaries.
3. `docs/ROADMAP.md` — implementation sequence.
4. `docs/DECISIONS.md` — decisions and constraints.
5. `docs/phases/PHASE_0_FOUNDATION.md` — current Phase 0 scope and acceptance criteria.

The original detailed architecture reference specifies a Node.js/TypeScript backend, React dashboard, Ink CLI, a shared `@flagdoctor/core` engine, Flagsmith Admin API integration, Tree-sitter-based extraction and local/GitHub/GitLab source providers. Follow that detailed architecture. If a future user instruction or reference conflicts with it, stop and explain the conflict before making a broad architectural change.

## 3. Target technology

- Language: TypeScript (strict mode).
- Backend: Node.js + Fastify.
- Dashboard: React + TypeScript (Vite).
- CLI: Commander + Ink.
- Static analysis: Tree-sitter with language/SDK-specific extractors.
- Graph visualization: React Flow.
- Validation/shared contracts: Zod and shared TypeScript types.
- Persistence for server mode: PostgreSQL (JSONB).
- Background work for server mode: Redis + BullMQ.
- Flagsmith integration: Flagsmith Admin API through a backend/core adapter.

Use a package manager and workspace tool consistently. This repository uses **npm workspaces** (explicitly migrated from pnpm); do not reintroduce pnpm or another package manager without a new user instruction.

## 4. Architectural invariants

- The CLI, dashboard/API and CI must call the same `@flagdoctor/core` diagnostic engine. Do not duplicate rule logic in the UI or CLI.
- Keep `core` independent of Fastify, React, Ink, database clients and other presentation/framework layers.
- Put source access behind a `SourceProvider` abstraction. Initial implementation starts with a local filesystem provider; GitHub and GitLab are later providers.
- Put Flagsmith HTTP access behind a dedicated adapter. Normalize remote API data into internal snapshot types before running rules.
- Keep scanning static and read-only. Never execute code from a scanned repository. Do not run `npm install`, package scripts, Gradle, builds or arbitrary repository commands to inspect source.
- Use a keyword prefilter only to skip irrelevant files. Tree-sitter AST extractors are the source of truth for high-confidence references.
- Resolve string literals and safe constants where supported. Mark unresolved/dynamic references as unresolved; do not guess.
- LLM-assisted resolution is optional, disabled by default, clearly labelled low-confidence, and must never create a high-confidence finding or fail a CI build.
- A disabled feature flag is not automatically an error.
- An unreferenced flag is only a possible cleanup candidate when the scan scope is known to include all relevant repositories.
- Environment differences are not automatically errors. Evaluate them against explicit policy or present them as informational differences.
- Keep source locations precise: repository, relative file path, line and column when available.

## 5. Flagsmith and secrets

- Use the Flagsmith Organisation API token for Admin API operations. It is a secret and must never be sent to the browser, committed, printed, or included in logs.
- Read credentials from environment variables or a secure credential store. Do not put secrets in `flagdoctor.yaml`, source files, fixtures or documentation.
- Keep the Flagsmith base URL configurable to support hosted and self-hosted instances.
- Treat the client-side environment key and the Admin API token as different credentials; never confuse them.
- Handle pagination, rate limits, retries/backoff and API errors in the adapter, not in UI components.
- Confirm endpoint fields against the actual Flagsmith API documentation/instance before relying on assumptions.

## 6. Diagnostics and trust

Use deterministic rule IDs and structured findings. Current planned rules:

- FD001 — Missing flag.
- FD002 — Archived flag referenced by code.
- FD003 — Possibly stale/unreferenced flag.
- FD004 — Type mismatch.
- FD005 — Environment drift.
- FD006 — Dynamic/unresolved reference.
- FD007 — Targeting test mismatch.

Each finding should carry severity, confidence, affected flag/environment, optional source location, message, suggestion and origin. High-confidence, CI-blocking results must come from deterministic AST/static analysis or explicitly controlled deterministic tests, not LLM guesses.

## 7. Security and reliability

- Apply least privilege to repository integrations.
- Do not log credentials or sensitive source contents.
- Limit scanned file count and file size; skip binary/generated/vendor/build output and respect `.gitignore`/configured exclusions.
- Use temporary isolated checkouts for remote repositories and clean them after scans.
- Make scans repeatable and identify them by repository/ref/commit/environment where possible.
- Validate external input at API boundaries with Zod.
- Avoid introducing authentication, multi-tenancy, cloud deployment, GitHub Apps, GitLab integration or background queues before the roadmap calls for them.

## 8. Working protocol for Claude

For every task:

1. Read this file and the relevant phase document.
2. Inspect the current repository before editing. Do not assume it is empty.
3. Summarize the intended changes and identify any conflicts or missing prerequisites.
4. Implement only the requested phase/scope. Do not silently add future-phase features.
5. Prefer small, cohesive changes and maintain clear package boundaries.
6. Add or update tests for behaviour introduced.
7. Run formatting, lint, typecheck, tests and builds that are available and relevant.
8. Fix failures caused by the changes. Do not hide failures or claim checks passed when they were not run.
9. Finish with a report containing: files changed, implementation details, commands/checks run and their results, known limitations, and recommended next task.

Do not delete user work, rewrite configuration wholesale, change package managers, or perform destructive Git operations without explicit approval.

## 9. Current instruction

Phase 0 — Project Foundation is complete. Do not begin Phase 1 until explicitly instructed. When a new task is assigned, follow `AGENTS.md`: inspect Git status, implement only that task, run the relevant checks, commit meaningfully and push to GitHub.
