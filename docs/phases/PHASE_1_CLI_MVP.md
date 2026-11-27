# Phase 1 — Local CLI MVP

**Status:** Phase 1 complete (Phase 1C delivered)
**Repository:** `Adispartan/FlagOps`
**Package manager:** npm only (npm workspaces and the committed `package-lock.json`). Do not use pnpm, Yarn, or globally installed project tooling. Install dependencies locally in the appropriate workspace.

**Target:** A developer can run FlagDoctor against a local JavaScript/TypeScript or Java repository, compare statically discovered feature-flag references against a selected Flagsmith environment, and receive deterministic terminal/JSON findings.

## 1. User outcome

From a target repository, a developer can configure a Flagsmith Management API connection and run a command such as:

```bash
npx flagdoctor scan --env production
```

FlagDoctor scans source files without executing repository code, fetches the selected Flagsmith project/environment snapshot, compares code references with configuration, and reports findings with exact source locations where available.

## 2. Phase 1 scope

### Included

- Local filesystem `SourceProvider` only; respect `.gitignore`, configured include paths and excludes.
- Configurable Flagsmith Management API base URL, project selection and environment mapping.
- Organisation API token supplied through environment variable; never saved in project YAML or committed.
- Normalized `FlagSnapshot` model.
- Hybrid scanner: keyword prefilter followed by Tree-sitter AST parsing and SDK-specific extraction.
- JavaScript/TypeScript and Java extractors.
- Literal flag-name extraction and conservative same-file constant resolution.
- Dynamic/unresolved references represented explicitly; never guessed as confirmed names.
- FD001 Missing flag, FD002 Archived flag referenced, FD004 Type mismatch, and FD006 Dynamic reference.
- Terminal/table and JSON reports.
- CLI entry points sufficient to configure and run a local scan (at minimum `init` and `scan`; other commands only if they fit without compromising correctness).
- Fixture-driven unit and integration tests, including mocked Flagsmith HTTP responses.

### Excluded

- React dashboard and FlagRadar graph UI.
- Fastify server, database, Redis/BullMQ, background workers or multi-tenant workspaces.
- GitHub/GitLab source providers, OAuth/GitHub App, webhooks and PR/MR annotations.
- CI policy automation beyond a reliable CLI exit code and machine-readable JSON output.
- FD003 stale flag as a definitive issue. It requires a complete repository inventory and is a later phase; do not label a flag stale from one partial local scan.
- FD005 environment drift matrix/policy engine (later visualization/configuration phase).
- FD007 identity/segment runtime targeting tests.
- LLM-based name resolution. LLM is off by default and outside this MVP.
- Any write operation against Flagsmith. Phase 1 is read-only.

## 3. Architecture constraints

- Keep the monorepo packages and dependency direction established in Phase 0.
- `@flagdoctor/core` owns source scanning, Flagsmith adapter/snapshot normalization, rules, and report data generation.
- `@flagdoctor/shared-types` owns cross-package types and Zod schemas.
- `@flagdoctor/cli` owns command parsing and terminal presentation; it should call the core engine, not duplicate scan logic.
- `@flagdoctor/api` and `@flagdoctor/web` remain placeholders in this phase; do not add server/dashboard features.
- CLI, future dashboard and future CI integrations must consume the same core diagnostic engine.
- Do not use regex as the source of truth for flag extraction. Keyword matching is only a prefilter.
- Do not execute target repository code, run package installation/build scripts, or load repository modules.
- Use deterministic AST-derived results for high-confidence findings. Dynamic references remain unresolved and informational.

## 4. Flagsmith integration requirements

Use the Flagsmith **Management API**, not the public SDK Flags API, for project/environment configuration inspection.

- Hosted Management API: `https://api.flagsmith.com/` (API routes are under `/api/v1/`).
- Default API prefix may be represented internally as `https://api.flagsmith.com/api/v1`; make base URL configurable for self-hosted instances and avoid accidentally duplicating `/api/v1`.
- Organisation API token header: `Authorization: Api-Key <token>`.
- Token is secret. Read it from `FLAGSMITH_TOKEN` (or the exact env name already established by project docs). Never put it in `flagdoctor.yaml`, browser code, logs, test snapshots or Git.
- Confirm exact endpoint paths, pagination, response schemas and field names against the live official API Explorer/Swagger at `https://api.flagsmith.com/api/v1/docs/`. The architecture PDF's endpoint list is a design starting point, not a substitute for checking the live schema.
- Support a configurable base URL for self-hosted instances.
- Handle non-2xx responses, timeouts, rate limits and pagination with bounded retries/backoff where appropriate.
- Normalize results into the project's `FlagSnapshot`; do not leak raw Flagsmith response shapes throughout core rules.
- Cache the fetched snapshot only within the scan process for Phase 1; persistent/distributed caching is later work.
- Do not call write endpoints.

Official references:
- Management API overview: https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api
- Authentication: https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/authentication
- API Explorer: https://api.flagsmith.com/api/v1/docs/

## 5. Scanner requirements

- Source provider exposes a stable interface and streams/list files without tying scanner logic to local filesystem APIs.
- Default local provider respects `.gitignore`, configured include paths and excludes; skip binary files, oversized files and generated/vendor directories.
- Prefilter candidate files using SDK imports/method keywords and configured wrapper names.
- Parse using Tree-sitter grammars for JavaScript, TypeScript and Java.
- Recognize only documented/registered SDK call patterns. Avoid treating arbitrary methods with similar names as Flagsmith calls.
- Extract string literals with precise file, line and column.
- Resolve conservative constants within the same file/scope where statically safe. Do not guess across arbitrary control flow.
- Mark dynamic expressions as `resolution: 'dynamic'`, with null `flagName` and FD006 informational finding.
- Preserve SDK/method metadata and snippets safely; avoid including secrets or excessive source text in reports.
- A parser error in one file must be reported as a scan diagnostic and must not silently invalidate all other files.

## 6. Rule semantics

- **FD001 Missing flag:** A literal/constant reference is not present in the selected project snapshot. High confidence only if the API fetch completed successfully and the selected project/environment mapping is valid. Add a suggestion only as a suggestion, never as an automatic correction.
- **FD002 Archived flag referenced:** A resolved reference matches a feature marked archived.
- **FD004 Type mismatch:** Only report when expected type is statically known and the configured value is demonstrably incompatible under the supported Flagsmith representation. If conversion/SDK semantics are uncertain, downgrade to warning or do not emit a confirmed mismatch.
- **FD006 Dynamic reference:** Name cannot be resolved statically. Informational only; it is not a confirmed missing flag and must never fail CI.
- A disabled feature is not itself an error.
- A failed or partial Flagsmith fetch must not produce misleading FD001 results; report connection/snapshot failure separately and fail the scan with configuration/connection exit code.

## 7. CLI/report requirements

At minimum:

```bash
flagdoctor init
flagdoctor scan --env production
flagdoctor scan --env production --format json
```

- `flagdoctor init` creates a safe starter configuration without secrets and explains the required environment variable.
- `flagdoctor scan` reads configuration, scans the current/local target, fetches the selected environment snapshot and invokes the shared core engine.
- Terminal output includes repository, commit if available, selected environment, counts and each finding's rule, severity, confidence, flag, file/line, message and suggestion.
- JSON output is stable, documented and suitable for CI consumption.
- Exit codes: `0` clean or warnings/info only; `1` confirmed errors; `2` configuration, authentication, API or scan setup failure. Do not use an unresolved dynamic reference alone to return `1`.
- Non-interactive mode must work in CI without requiring TTY prompts.

## 8. Security and reliability

- Read-only Flagsmith API use.
- Never execute target repository code or install its dependencies.
- Secrets only from environment variables/secure local credential mechanisms; redact from errors/logs.
- Bound file count, individual file size, request timeouts and retries.
- Avoid path traversal and ensure configured paths stay within the selected repository root.
- Tests use fixtures and mocked HTTP; they must not require a real Flagsmith token or network access.
- Add an optional manual smoke-test guide for a developer's own Flagsmith account, but do not make live credentials a test prerequisite.

## 9. Acceptance criteria

- `npm install`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm run test` and `npm run format:check` pass.
- LocalProvider obeys `.gitignore` and excludes.
- Flagsmith adapter authenticates with `Authorization: Api-Key`, uses configurable base URL, handles errors/pagination and maps fixture responses to normalized snapshot.
- JavaScript/TypeScript and Java fixtures produce exact flag names and source locations for supported SDK call patterns.
- Constant references resolve only where safe; dynamic references are FD006 info.
- FD001, FD002 and FD004 have positive and negative tests; disabled flags are not reported as errors.
- A failed/partial Flagsmith snapshot does not create false missing-flag findings.
- Terminal and JSON reports agree because both consume the same `Finding[]` data.
- CLI exit codes follow the defined contract.
- No Phase 2+ scope has been implemented.
- Each subprompt ends with a meaningful commit pushed to `origin/main`, unless verification/push fails—in which case the agent reports the blocker and stops.

## 10. Implementation order

1. Prompt 1A — local source provider, Flagsmith adapter, snapshot/config contracts.
2. Prompt 1B — Tree-sitter scanner and JavaScript/TypeScript + Java extractors.
3. Prompt 1C — deterministic rules, CLI integration and terminal/JSON reporting.

Do not start a later subprompt until the previous completion report has been reviewed and accepted.
