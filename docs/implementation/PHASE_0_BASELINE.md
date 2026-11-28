# Phase 0 — Repository Baseline and Architectural Review

> Status: baseline documentation produced. Implementation of Phase 0 tasks has not started; this document records the facts that must be re-verified before any phase begins.

## 1. Objective

Establish a verified, shared description of the current repository, the dependency map between A/B/C/D, the decisions that must change, and the external prerequisites. Do not change source files during this phase.

## 2. Verification performed for this document

| Check | Result |
|---|---|
| `git status --short --branch` | `## feat/flagdoctor-cinematic-homepage...origin/feat/flagdoctor-cinematic-homepage`, clean working tree |
| `git log --oneline -5` | tip `1614320 Fronend updated`; then `aa323ed`, `3207b2d`, `02e9c63`, `d3e48f4` |
| Branch inventory | local `main` at `a5c74ca`, behind `origin/main` by 1; `feat/flagdoctor-homepage` at `72b4e2d` |
| Documentation read | `AGENTS.md`, `CLAUDE.md`, `README.md`, `PRODUCT_SPEC.md`, `DECISIONS.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `MANUAL_SMOKE_TEST.md` |
| Public Flagsmith OpenAPI spec | fetched from `https://api.flagsmith.com/api/v1/swagger.json` on 2026-11-28; path-level facts recorded in §7 |
| Prior verification (from repository audit, not re-run here) | `npm run typecheck`, `lint`, `test`, `format:check` passed; 24 test files / 142 tests; `build` not run in that audit to avoid writing artifacts |

Re-run `git status` and the verification commands at the start of implementation; this snapshot can become stale.

## 3. Existing repository inventory

### 3.1 Packages and dependencies (verified)

| Package | Purpose | Runtime dependencies |
|---|---|---|
| `packages/shared-types` | Zod contracts, canonical types | `zod` |
| `packages/core` | Scanner, adapter, rules, reports, graph data | `@flagdoctor/shared-types`, `ignore`, `tree-sitter-wasm`, `web-tree-sitter`, `yaml` |
| `packages/cli` | Commander + Ink CLI (`init`, `scan`) | `@flagdoctor/core`, `commander`, `ink`, `react` |
| `packages/api` | Placeholder | `@flagdoctor/core` only; `src/index.ts` exports `API_PHASE` and `describeApi()` |
| `packages/web` | React + Vite dashboard | `@flagdoctor/core`, `@flagdoctor/shared-types`, `gsap`, `react`, `react-dom`, `react-router-dom`, `three` |

Root scripts: `build`, `clean`, `typecheck`, `lint`, `format`, `format:check`, `test`, `flagdoctor`, `web:dev`, `web:build`. npm workspaces only; do not reintroduce pnpm.

### 3.2 Existing core modules

| Module | Files | Behavior |
|---|---|---|
| Scanner | `packages/core/src/scan/Scanner.ts`, `parser.ts`, `prefilter.ts`, `constants.ts`, `sdkPatterns.ts`, `extractors/context.ts`, `extractors/jsTs.ts`, `extractors/java.ts`, `extractors/index.ts` | prefilter → Tree-sitter parse → SDK extractors; literal and safe in-scope constant resolution; dynamic references as `flagName: null`; per-file diagnostics; file/size limits; `AbortSignal` |
| Source | `packages/core/src/source/LocalProvider.ts`, `gitignore.ts`, `SourceProvider.ts` | POSIX-relative paths, nested `.gitignore`, include/exclude, symlink refusal, no code execution |
| Flagsmith | `packages/core/src/flagsmith/client.ts`, `FlagsmithAdapter.ts`, `discovery.ts`, `normalize.ts`, `dto.ts`, `errors.ts` | `Api-Key` org token, base URL normalization, pagination (`MAX_PAGES = 50`), retry/backoff for 429/5xx/timeout/network, typed errors, redaction; normalized snapshot; read-only discovery |
| Rules | `packages/core/src/rules/evaluate.ts` | FD001 (missing), FD002 (archived), FD004 (type mismatch, SDK/method gated), FD006 (dynamic); stable IDs from `sha256(ruleId|flag|file|line|column|method)` |
| Engine | `packages/core/src/engine/runScan.ts` | Orchestrates scan + snapshot + rules; failed/malformed snapshot yields `status: 'failed'` with **no** rule findings; parse/read errors yield `partial` |
| Reports | `packages/core/src/report/json.ts`, `terminal.ts` | Same `Finding[]`; versioned JSON (`schemaVersion: 1`) |
| Config | `packages/core/src/config/loadConfig.ts`, `env.ts`, `formatConfig.ts` | Strict YAML, rejects secret-looking keys; `.env` load/upsert |

### 3.3 Existing shared contracts

`packages/shared-types/src/index.ts` includes `severitySchema`, `confidenceSchema`, `expectedTypeSchema`, `referenceResolutionSchema`, `findingOriginSchema`, `FlagReference`, `flagsmithConfigSchema` (with `environment` **or** `environments` alias map), `adapterErrorSchema`, `featureEnvironmentStateSchema`, `normalizedFeatureSchema`, `flagSnapshotSchema`, `ruleIdSchema` (currently only `FD001|FD002|FD004|FD006`), `findingSchema`, `scanDiagnosticSchema`, `scanReportSchema`, `flagdoctorConfigSchema`.

Important: `scanReportSchema` has no snapshot and no references — only `project`, `environment`, `fetchedAt`, `repository`, `commit`, `summary`, `findings`, `diagnostics`, `error`.

### 3.4 Existing CLI

`packages/cli/src/index.ts`: `init` and `scan`; `--env`, `--root`, `--ci`, JSON output; exit codes 0/1/2. `packages/cli/src/setup.ts`: interactive wizard, masked token prompt, `.env` upsert, read-only project/environment discovery, git clone import for remote sources.

### 3.5 Existing frontend

Routes in `packages/web/src/App.tsx`: `/`, `/login`, `/signup`, `/dashboard`, `/repositories`, `/scans/new`, `/scans`, `/scans/:scanId`, `/flag-radar`, `/environments/compare`, `/settings`, `*` fallback.

App shell: `components/app/AppShell.tsx` (grouped collapsible sidebar, mobile drawer, persistence). UI primitives: `components/app/ui.tsx`. Theme: `theme/ThemeProvider.tsx`, `theme/storage.ts`.

Data services: `services/scanService.ts` (validated import into `localStorage`), `repositoryService.ts`, `radarService.ts`, `comparisonService.ts`, `sidebarPreference.ts`.

Limitations: no server calls; `comparisonService.ts` explicitly states full snapshot and identity/multivariate comparison are unavailable; auth pages are UI-only and state that authentication is not configured.

### 3.6 Tests (EXISTING, 24 files)

Core (12): `config/env`, `config/loadConfig`, `engine/runScan`, `flagsmith/client`, `flagsmith/discovery`, `flagsmith/FlagsmithAdapter`, `flagsmith/normalize`, `rules/evaluate`, `scan/prefilter`, `scan/Scanner`, `source/LocalProvider`, `index`.
CLI (3): `cli`, `index`, `setup`. Web (7): `index`, `services/comparisonService`, `services/radarService`, `services/repositoryService`, `services/scanService`, `services/sidebarPreference`, `theme/storage`. Shared-types (1), API (1 placeholder smoke).

All Flagsmith HTTP tests inject a mock `fetchImpl`; no live-account test exists.

### 3.7 Documentation drift (identified, not yet fixed)

- `README.md` still describes `packages/api` and `packages/web` as placeholders and says no dashboard/server features are implemented, while a full dashboard exists.
- `docs/ROADMAP.md` ends at Phase 1 for implementation status, with Phase 2+ proposed.
- `docs/PRODUCT_SPEC.md` includes FD003/FD005/FD007, but only FD001/2/4/6 are implemented.
- Fixing this drift is part of Phase 7, not this documentation task.

## 4. Dependency map for A, B, C, D

```mermaid
graph TD
    subgraph FOUNDATION[Existing foundation]
        SCAN[Scanner + references]
        RULE[Rule engine]
        FSREAD[Flagsmith read adapter]
        TYPES[Shared Zod contracts]
        WEB[App shell + pages]
    end
    subgraph PLATFORM[Phase 2 platform]
        API[Fastify API]
        DB[(PostgreSQL)]
        AUTH[Auth + RBAC]
        SNAP[Full snapshot artifact]
        AUDIT[Audit log]
    end
    FD003[FD003 coverage + candidates] --> SCAN
    FD003 --> TYPES
    A[Phase 3 A: Retirement] --> SCAN
    A --> RULE
    A --> AUTH
    A --> DB
    B[Phase 4 B: Governance] --> FSREAD
    B --> AUTH
    B --> DB
    B --> AUDIT
    D[Phase 5 D: Analytics] --> TYPES
    D --> AUTH
    D --> DB
    C[Phase 6 C: Policies] --> B
    C --> D
    C --> FSREAD
    C --> AUDIT
    ALL[Phase 7 integration] --> A
    ALL --> B
    ALL --> C
    ALL --> D
    ALL --> WEB
```

Shared prerequisites:

| Prerequisite | Needed by |
|---|---|
| Coverage contract + FD003 rule schema | FD003, A |
| Full normalized snapshot at report/API boundary | A, B, C, D |
| Real identity + RBAC | A (approval), B, C, D (ingestion auth) |
| Persistence + migrations | A, B, C, D |
| Append-only audit | B, C |
| Git provider (GitHub/GitLab) | A (cross-file / patch application) |
| Segment/override and change-request API verification | B, C |
| Exposure event data | C thresholds, D |

## 5. Architectural decisions requiring review

| Decision | Current text | Required change | Phase |
|---|---|---|---|
| **D-005 Read-only Flagsmith access** | "Initial Flagsmith integration reads configuration through the Admin API. Scanning does not toggle or modify flags." | D-011 was **APPROVED 2026-11-28** and recorded in `docs/DECISIONS.md`: a narrowly scoped, server-side write gateway sits outside scan orchestration. D-005 remains fully in force for scans and diagnostic reads. Write endpoint behavior remains UNVERIFIED until sandbox testing. | 6 |
| D-006 Credentials never client-side | Org tokens stay local/server-side; never in React | Preserve unchanged. All new backend adapters and webhook handlers must comply. | all |
| D-009 Static analysis does not claim runtime truth | Graph edges are references, not traffic | Preserve. D analytics deals in observed events and must label observational results as association, not causality. | 5 |
| D-010 Conservative diagnostic semantics | Unreferenced flags are cleanup candidates only with complete coverage | Preserve and operationalise as the FD003 coverage contract. | 1 |
| D-003 AST source of truth | Prefilter only; AST is authority | Preserve for FD003 and A; patch generation must be AST-aware, not regex. | 1, 3 |
| D-001 One shared engine | CLI/API/CI call core | Preserve. Policy evaluation and statistics should be pure core modules where possible; persistence/HTTP stay in API. | all |
| D-004 LLM optional/non-authoritative | Off by default, low confidence | Preserve. Nothing in A–D requires an LLM. | all |
| D-007 Local repository first | Local before GitHub/GitLab | Preserve; add remote providers in Phase 3 when A needs PR/diff workflows. | 3 |

## 6. Prerequisites and blockers

| Item | Type | Notes |
|---|---|---|
| Authorised Flagsmith sandbox project + org token | External credential | Required for live verification of segments, overrides, change requests and writes. Never production. |
| PostgreSQL instance | Infrastructure | Phase 2 |
| Redis (only if async scans are needed) | Infrastructure | Defer until a concrete requirement appears |
| Encryption key / KMS for credentials | Infrastructure | Phase 2 |
| Invitation flow with initial workspace owner | Approved decision (D-014) | Phase 2; needed for genuine second-person approval |
| Slack app credentials + signing secret | External credential | Phase 4; live delivery UNVERIFIED until provided |
| Discord application public key + bot token | External credential | Phase 4 |
| Git provider tokens | External credential | Phase 3 |
| Event source / instrumented app | External dependency | Phase 5; without it, analytics must use clearly labelled sample data and remain UNVERIFIED for live use |

## 7. Flagsmith API facts verified from public swagger (2026-11-28)

These are **path-level facts only**. They do not prove response shapes, permissions or edition availability. Items marked UNVERIFIED must be exercised against a sandbox instance before implementation relies on them.

| Capability | Verified path(s) | Status |
|---|---|---|
| Projects | `GET /api/v1/projects/` | EXISTING adapter uses it |
| Environments | `GET /api/v1/environments/?project=...` | EXISTING adapter uses it |
| Features | `GET /api/v1/projects/{id}/features/` | EXISTING adapter uses it |
| Feature states | `GET /api/v1/environments/{api_key}/featurestates/` | EXISTING adapter uses it |
| Segments | `GET/POST /api/v1/projects/{project_pk}/segments/`, `/segments/{id}/`, `/segments/{id}/associated-features/`, `/segments/{id}/members/`, `/api/v1/segments/get-by-uuid/{uuid}/` | Path VERIFIED; shapes/plans UNVERIFIED |
| Feature segments / overrides | `/api/v1/features/feature-segments/`, `/{id}/`, `/get-by-uuid/{uuid}/`, `/update-priorities/`, `/api/v1/environments/{key}/features/{pk}/create-segment-override/` | Path VERIFIED; live behavior UNVERIFIED |
| Experimental writes | `/api/__future__/environments/{key}/features/{id}/` GET/PUT/PATCH; `/segment-overrides/{segment_id}/` DELETE | Path VERIFIED; experimental, UNVERIFIED |
| Feature state writes | `/api/v1/features/featurestates/{id}/`, `/api/v1/environments/{key}/featurestates/{id}/` | Path VERIFIED; UNVERIFIED |
| Change requests | `/api/v1/environments/{key}/create-change-request/`, `/list-change-requests/`, `/api/v1/features/workflows/change-requests/{id}/`, `.../approve/`, `.../commit/` | Path VERIFIED; whether segment overrides are supported is UNVERIFIED |
| Audit | `GET /api/v1/audit/` (filters: `environments`, `is_organisation_level`, `is_system_event`, `organisation`, `project`, `search`, `page`, `page_size`), `GET /api/v1/audit/{id}/`, `GET /api/v1/organisations/{pk}/audit/` | Path VERIFIED; response fields UNVERIFIED |
| Analytics ingestion | `POST /api/v1/analytics/flags/` (Environment API Key security) | Path VERIFIED; no general read-back/correlation endpoint confirmed |
| Environment metrics | `GET /api/v1/environments/{key}/metrics/` | Path VERIFIED; fields UNVERIFIED |
| Experiments | `/experiments/`, `/experiments/{id}/exposures/`, `/experiments/{id}/results/`, `/experiment-metrics/` | Path VERIFIED; Flagsmith's own experiment model, not FlagDoctor analytics |
| Stale flags | `GET /api/v1/admin/dashboard/stale-flags/` | Path VERIFIED; swagger documents **no response body** → UNVERIFIED |
| Cleanup issue | `POST /api/v1/organisations/{pk}/github/create-cleanup-issue/` | Path VERIFIED; swagger documents **no response body** → UNVERIFIED |
| Slack integrations | `/api/v1/environments/{key}/integrations/slack/`, `/slack-channels/`, `/oauth/`, `/signature/` | Flagsmith's own integration config, not FlagDoctor's bot |

## 8. Phase 0 deliverables and acceptance criteria

- [x] Repository instructions and canonical docs read.
- [x] Git state and branch inventory recorded.
- [x] Package/dependency/test inventory recorded with file paths.
- [x] A/B/C/D dependency map produced.
- [x] Decisions needing revision listed; D-005 change scoped to a separate gateway.
- [x] Flagsmith API path facts recorded; unverified capabilities marked.
- [x] Credentials, database and auth requirements identified.
- [x] User approval recorded for D-011 and Phase 2 infrastructure choices (D-013 PostgreSQL/SQL migrations; D-014 invitation identity, Argon2id, secure sessions and CSRF).
- [ ] Flags/edition limits for segment and change-request endpoints verified in a sandbox instance.
- [ ] Phase estimates reviewed and accepted by the user.

Phase 0 is **not complete** until the two unchecked items are resolved. They are verification/estimation gates, not code tasks. Approval of D-011 does not make any UNVERIFIED Flagsmith behavior verified.
