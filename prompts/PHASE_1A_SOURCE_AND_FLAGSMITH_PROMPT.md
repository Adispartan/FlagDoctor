# HY4 Prompt — Phase 1A: Local Source Provider + Flagsmith Adapter

You are working in `D:\Projects\FlagOps` on FlagDoctor. Read `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCT_SPEC.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md` and `docs/phases/PHASE_1_CLI_MVP.md` before editing. Inspect the actual repository and current Git state first.

## Project tooling constraint

Use **npm only**. Preserve npm workspaces and `package-lock.json`. Do not use pnpm or Yarn, do not install project tools globally, and install any new dependency locally in the correct workspace. Run all repository checks with the existing root npm scripts.

## Goal
Implement the Phase 1A foundation only: a local filesystem SourceProvider, safe configuration/credential loading, a Flagsmith Management API adapter, and normalized snapshot construction. This must be testable independently and must not add scanner/parser/rule/CLI product functionality yet.

## Required implementation

1. Preserve the established npm workspaces, strict TS settings, package boundaries and existing tests.
2. In `@flagdoctor/shared-types`, add/complete validated shared schemas/types for source files, source provider options, Flagsmith connection/config, normalized feature/environment snapshots and adapter errors. Keep types aligned with the architecture docs. Avoid overdesign.
3. In `@flagdoctor/core`, define the `SourceProvider` interface and implement `LocalProvider`:
   - root path is explicit or safely defaults to the current working directory;
   - include/exclude patterns are configurable;
   - respect `.gitignore`;
   - skip binary files, oversized files, `node_modules`, `.git`, build output and common generated folders by default;
   - normalize relative paths and provide stable file metadata;
   - never execute code or install dependencies;
   - reject paths escaping the repository root.
4. Implement a Flagsmith Management API adapter:
   - hosted default base URL `https://api.flagsmith.com/api/v1` (make self-hosted base URL configurable; normalize URL joining so `/api/v1` is not duplicated);
   - secret organisation token from `FLAGSMITH_TOKEN` (check repository conventions first; if another name is already documented, preserve or explicitly reconcile it);
   - header exactly `Authorization: Api-Key <token>`;
   - use the Management API, not the public SDK Flags API;
   - read-only requests only;
   - verify endpoint routes and response fields against the current official API Explorer before implementation: https://api.flagsmith.com/api/v1/docs/ and docs at https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api;
   - support project, environment and feature/environment state retrieval needed to build the normalized snapshot;
   - handle pagination, non-2xx responses, 401/403, 404, rate limiting, timeouts and malformed response data with typed/redacted errors;
   - bounded retries/backoff only for retryable conditions;
   - never log or serialize the token.
5. Add a config parser/schema for safe `flagdoctor.yaml` fields: local repository root/include/exclude paths, Flagsmith base URL/project identifier/environment mapping and rule settings if already specified. Secrets must never be accepted in the file. Prefer the smallest implementation needed by the architecture. If YAML parsing dependency is needed, justify it and install locally only.
6. Keep raw Flagsmith API DTOs private to the adapter. Normalize the result to `FlagSnapshot` as defined by the architecture, including project, fetch timestamp, feature name/id/type/archive state and per-environment enabled/value data where the API provides them. Do not invent missing fields; represent unknown/unavailable explicitly.

## Tests

- Unit tests for URL normalization, auth header, pagination, timeout/error handling, redaction and snapshot normalization.
- Mock the HTTP layer; tests must not contact Flagsmith or require credentials.
- LocalProvider tests for `.gitignore`, include/exclude patterns, binary/large files, stable relative paths and path traversal.
- Add fixtures that reflect verified API response shapes. Keep secrets out of fixtures.

## Out of scope

Do not implement Tree-sitter, extractors, FD rules, CLI commands, dashboard, Fastify routes, DB, Redis, GitHub/GitLab, webhooks or LLM functionality in this prompt.

## Verification
Run and report actual results for:

```bash
npm run build
npm run typecheck
npm run lint
npm run test
npm run format:check
```

Also inspect dependency direction and `npm ls --workspaces --depth=0`.

## Git workflow — mandatory
Before changes, inspect `git status --short --branch` and recent commits. Do not overwrite user work. After implementation and passing verification, review the diff, create one meaningful commit (for example `feat(core): add local source and Flagsmith snapshot adapters`) and push it to `origin/main`. No force-push. If remote has unexpected commits, reconcile safely and report. If verification fails, do not claim completion or push failing work as complete. Report any local uncommitted state honestly.

## Completion report
List files created/modified, public interfaces added, exact API routes/schema sources verified, security behavior, tests and their actual results, commit hash, push result, known limitations, and confirm no out-of-scope functionality was added. Stop after Phase 1A.
