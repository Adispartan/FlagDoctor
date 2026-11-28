# Phase 1 — Complete Scan Coverage and FD003

**Goal:** A developer can scan a repository whose coverage is known to be complete and receive a reliable cleanup-candidate report; incomplete scans are explicitly excluded from stale classification.

**Depends on:** Phase 0 baseline (verified). **Does not depend on:** the backend platform (Phase 2).

## 1. Existing functionality to reuse

- `packages/core/src/scan/Scanner.ts` — `scanSources()` returns `references`, `scannedFiles`, `skippedFiles`, `diagnostics`.
- `packages/core/src/source/LocalProvider.ts` — file discovery, nested `.gitignore`, include/exclude, file-count and file-size limits, symlink refusal.
- `packages/core/src/scan/prefilter.ts` — extension mapping and prefilter; never emits references.
- `packages/core/src/rules/evaluate.ts` — rule evaluation pattern and `findingId()` hashing.
- `packages/shared-types/src/index.ts` — `FlagReference`, `FlagSnapshot`, `Finding`, `ScanReport`, `scanDiagnosticSchema`, `ruleIdSchema`.
- `packages/core/src/report/json.ts`, `terminal.ts` — report formatting.
- `packages/cli/src/index.ts` — `scan` command and exit codes.
- `packages/web/src/services/scanService.ts`, `pages/ScanResultsPage.tsx`, `pages/DashboardPage.tsx` — report import and display.

## 2. Proposed modules

```text
packages/shared-types/src/index.ts          # extend ruleIdSchema; add coverage + candidate contracts
packages/core/src/coverage/coverage.ts       # NEW: build/validate coverage record
packages/core/src/rules/stale.ts             # NEW: workspace-level FD003 evaluation
packages/core/src/engine/runScan.ts          # include coverage in result/report artifact
packages/core/src/report/json.ts             # serialize coverage + candidates compatibly
packages/cli/src/index.ts                    # CLI presentation of FD003 and coverage
packages/web/src/services/scanService.ts     # validate imported coverage (when schema changes)
packages/web/src/pages/ScanResultsPage.tsx   # show coverage + candidate evidence
packages/web/src/pages/DashboardPage.tsx     # include FD003 in rule breakdown
```

Phase 1 runs before the backend, so coverage artifacts are carried in the **JSON report artifact** and the existing import flow. Phase 2 must persist them in PostgreSQL without breaking `schemaVersion: 1` compatibility.

## 3. Repository coverage contract (PROPOSED)

A coverage record is a first-class artifact, not a derived guess.

```ts
interface ScanCoverage {
  schemaVersion: 1;
  status: 'complete' | 'partial' | 'incomplete' | 'cancelled';
  roots: readonly {
    root: string;
    repository: string | null;
    ref: string | null;
    commit: string | null;
    include: readonly string[];
    exclude: readonly string[];
  }[];
  discoveredFiles: number;
  scannedFiles: number;
  skippedFiles: number;
  intentionalExclusions: readonly {
    path: string;
    reason: 'gitignore' | 'configured_exclude' | 'generated_or_vendor' | 'unsupported_language' | 'minified_or_map';
  }[];
  unexpectedFailures: readonly {
    path: string;
    reason: 'read_error' | 'parse_error' | 'size_limit' | 'file_limit' | 'cancelled' | 'provider_error';
    detail: string;
  }[];
  declaredRepositories: readonly string[];
  undeclaredRepositories: readonly string[];
  evaluatedAt: string;
}
```

### 3.1 Distinguishing exclusions from failures

- `intentionalExclusions` are expected and do not by themselves invalidate coverage. They must still be visible in the report.
- `unexpectedFailures` always invalidate complete coverage. This includes parse errors, read errors, size/count limits and cancellation.
- A scan is `complete` only when `status === 'complete'`, `unexpectedFailures.length === 0`, declared repositories were all successfully enumerated, and no required root was cancelled.
- `partial` (any source diagnostic), `incomplete` (undeclared or unscanned root) and `cancelled` never produce FD003 candidates.

### 3.2 Completeness policy

`FlagdoctorConfig` already has `repository.root/include/exclude` and explicit environment aliases. Phase 1 adds an explicit list of repositories that constitute the workspace for stale analysis. Without that declaration, FD003 must emit **no candidate findings** and instead report an informational coverage warning.

## 4. FD003 evaluation

### 4.1 Rule contract

- Add `FD003` to `ruleIdSchema` in `packages/shared-types/src/index.ts`.
- Update `packages/shared-types/src/index.test.ts` (it currently asserts FD003 is rejected).
- `Finding` gains no new required fields; evidence lives in `message`/`suggestion` plus a candidate artifact in the report.
- Severity: `warning`; confidence: `medium` when coverage is complete and no ambiguity exists, `low` otherwise (but low-confidence candidates should only be emitted when coverage is complete — see below).
- Stable ID: reuse the hashed-ID strategy with a **flag-level** hash, e.g. `sha256('FD003' | flagName | environment | repository-set-id)`; do not copy the reference-level `findingId()` because FD003 has no single source location.

### 4.2 Algorithm

```mermaid
flowchart TD
    A[Flag inventory from snapshot] --> B{Coverage complete?}
    B -- No --> C[Emit coverage warning<br/>NO FD003 candidates]
    B -- Yes --> D[Collect references for workspace]
    D --> E{Any reference to flag?}
    E -- Literal/constant --> F[Not a candidate]
    E -- Dynamic/unresolved --> G[Conservative: not a candidate<br/>report ambiguity]
    E -- None --> H{Archived or recently changed?}
    H -- Archived --> I[Candidate: archived + unreferenced<br/>low/medium]
    H -- Active --> J[Candidate: unreferenced<br/>medium]
    J --> K[Attach evidence: repos, files, env states, coverage]
```

Conservative rules:

1. A flag with any high-confidence literal or constant reference is never a candidate.
2. A flag with only dynamic/unresolved references is not classified as stale; report the ambiguity using FD006 evidence instead.
3. Wrappers registered in config count as references when their resolved name matches (`extractors/context.ts` behavior).
4. Environment state differences do not make a flag stale or safe to remove. Include per-environment state as context only.
5. Archived flags that are unreferenced are candidates with an explicit "confirm before deleting remotely" suggestion.
6. Never describe a candidate as confirmed safe deletion. Wording: "cleanup candidate", "verify ownership, rollout and external consumers before removal".
7. Only flags present in the successfully fetched snapshot can be candidates. A failed snapshot yields no findings (existing engine invariant).
8. Flags whose name cannot be reliably matched to references (e.g. case-normalization ambiguity) are not candidates.

### 4.3 Workspace-level aggregation

- FD003 is evaluated after scanning **all** configured roots, not per file.
- Report must list: candidate flag name, environment, repositories scanned, count of scanned files, intentional exclusions, and the exact evidence supporting "no references".
- Multiple scans of the same workspace must be comparable; include a deterministic workspace identity derived from sorted root/repository/ref values.

## 5. Frontend integration

- `pages/ScanResultsPage.tsx`: render FD003 findings with a coverage panel; show evidence and the "confirm before removal" wording.
- `pages/DashboardPage.tsx`: add FD003 to rule breakdown counts (requires `ruleIdSchema` extension).
- `components/ProblemSection.tsx`, `NetworkOverview.tsx`, `HorizontalProcess.tsx`, `data.ts`: **illustrative** landing-page content may stay as-is; do not present it as real FD003 data.
- No new page is required; reuse existing report workflows.

## 6. CLI and JSON reporting

- `flagdoctor scan --env production --format json` includes `coverage` and FD003 candidates in the versioned artifact while preserving existing fields.
- Terminal output prints coverage status and candidate count; incomplete coverage prints a clear warning and **no** candidate list.
- Exit codes: preserve 0/1/2 semantics. An FD003 warning does not by itself fail a scan (`warning`/`info` only).

## 7. Error handling

| Situation | Required behavior |
|---|---|
| A root is cancelled | coverage `cancelled`; no FD003 |
| Read/parse error in any file | coverage `partial`; no FD003 |
| Size/count limit hit | coverage `incomplete`; no FD003 |
| Snapshot fetch fails | `status: 'failed'`; no findings (existing invariant) |
| No workspace declaration | informational coverage warning; no FD003 |
| Configured root does not exist | provider error recorded; no FD003 |
| Dynamic-only references | ambiguity noted; no FD003 |

## 8. Tests (PROPOSED)

| File | Cases |
|---|---|
| `packages/core/src/coverage/coverage.test.ts` | complete vs partial/incomplete/cancelled; intentional exclusion vs read failure; size limit; cancelled; missing root; nested gitignore |
| `packages/core/src/rules/stale.test.ts` | unreferenced active flag; archived flag; literal reference; constant reference; dynamic-only; wrapper reference; env-difference context; failed snapshot; incomplete coverage; workspace aggregation |
| `packages/shared-types/src/index.test.ts` | FD003 accepted; invalid candidate payloads rejected; backward compatibility of `ScanReport` |
| `packages/cli/src/cli.test.ts` | JSON includes coverage/candidates; terminal warning wording; exit codes unchanged |
| `packages/web/src/services/scanService.test.ts` | imports report with coverage; rejects malformed coverage |
| `packages/web/src/pages` tests (if test infra added) | FD003 rendered as candidate with evidence; no candidate shown for partial coverage |

## 9. Security and trust

- Coverage paths must be relative and normalized; no absolute paths from scanned content are emitted.
- Do not log source snippets or secrets.
- Do not claim "complete coverage" from an empty file list; require at least one successfully scanned file or an explicit empty-repository contract.

## 10. Acceptance criteria

- [ ] `FD003` is a valid `RuleId` and invalid-rule test updated.
- [ ] Coverage record distinguishes intentional exclusions from unexpected failures.
- [ ] No FD003 is emitted for partial, incomplete, cancelled or failed scans.
- [ ] No FD003 is emitted for a flag with a literal, constant, wrapper or dynamic-only reference.
- [ ] Complete scans emit candidate findings with evidence, confidence and non-destructive wording.
- [ ] CLI, JSON and existing frontend report workflows display candidates and coverage.
- [ ] Existing FD001/2/4/6 behavior and exit codes remain unchanged.
- [ ] New tests pass; typecheck, lint, format check and build pass.
- [ ] `IMPLEMENTATION_STATUS.md` updated with real command results and commit hash.

## 11. Estimated remaining work

Small-to-medium: contract extension + coverage module + workspace rule + CLI/web wiring + tests. No external credentials or infrastructure are required. Full estimate must be confirmed at phase start.
