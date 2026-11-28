# Phase 3 — A: Intelligent Flag Retirement Engine

**Goal:** A developer can identify an eligible flag, understand which code paths are candidates for removal, generate a real reviewable patch, explicitly approve it, apply it safely, and receive an actual validation report. Remote Flagsmith deletion is never automatic.

**Depends on:** Phase 1 (FD003/coverage), Phase 2 (backend, identity, persistence). Phase 4 approval infrastructure is shared but Phase 3 may use its own scoped patch-approval records if necessary; do not duplicate identity.

## 1. Existing functionality to reuse

- `packages/core/src/scan/*` — AST parsing and `FlagReference` evidence (file, line, column, SDK, method, expected type, resolution).
- `packages/core/src/scan/extractors/context.ts` — `walk()`, `buildReference()`, wrapper handling.
- `packages/core/src/scan/constants.ts` — safe constant resolution and scope chains; extend for branch conditions rather than reimplementing.
- `packages/core/src/rules/stale.ts`, `packages/core/src/coverage/coverage.ts` from Phase 1.
- `packages/core/src/flagsmith/FlagsmithAdapter.ts` — feature inventory and environment state.
- `packages/shared-types/src/index.ts` — contracts; add retirement-specific schemas here.
- `packages/web/src/services/radarService.ts` + `FlagRadarPage.tsx` — repository→file→flag relationship model.
- `packages/web/src/components/app/ui.tsx`, `AppShell.tsx` — UI primitives and shell.

## 2. Proposed modules

```text
packages/core/src/retirement/
├── signals.ts           # aggregate evidence per flag
├── branches/
│   jsTs.ts              # if/ternary/switch/logical expressions
│   java.ts              # if/ternary/switch
│   model.ts             # BranchRegion, SurvivingPath, risk flags
├── crossFile.ts         # imports, wrappers, shared helpers, tests
├── transform/
│   registry.ts          # explicit supported-pattern registry
│   patch.ts             # AST-aware edit generation, unified diff
│   apply.ts             # hash checks, conflict detection, rollback
└── validate.ts          # run configured checks, collect real results
packages/api/src/domain/retirement/   # services, routes, persistence
packages/web/src/services/retirementService.ts
packages/web/src/pages/RetirementPage.tsx, CleanupProposalPage.tsx
packages/web/src/components/retirement/DiffViewer.tsx
```

## 3. Workflow

```mermaid
flowchart TD
    A[Candidate from FD003] --> B[Gather signals:<br/>refs, coverage, env state,<br/>history, wrappers, tests]
    B --> C{Can surviving path be<br/>determined conservatively?}
    C -- No --> D[Ask developer to select<br/>final flag state]
    C -- Yes --> E[Branch analysis per language]
    D --> E
    E --> F{All constructs supported?}
    F -- No --> G[Report unsupported constructs;<br/>no patch for those regions]
    F -- Yes --> H[Generate AST-aware patch<br/>+ diff + explanations]
    H --> I[Developer reviews each edit]
    I --> J{Approve?}
    J -- No --> K[Discard proposal]
    J -- Yes --> L[Verify file hashes +<br/>no concurrent changes]
    L --> M[Apply to local working copy]
    M --> N[Run tests/typecheck/build]
    N --> O{Validation passed?}
    O -- Yes --> P[Report success + final diff]
    O -- No --> Q[Offer rollback; report failures]
```

## 4. Retirement intelligence

Signals to aggregate per flag (all must be evidence-backed):

- Reference count and locations from scanner; literal/constant vs dynamic.
- Complete coverage status from Phase 1; never ignore `partial`/`incomplete`.
- Flag archived status, type and environment state from normalized snapshot.
- Time since last change **only when reliably available** from verified Flagsmith audit data; otherwise omit, do not guess.
- Environment overrides and segment overrides (Phase 4 data) as risk indicators; do not generate patches that silently remove override semantics.
- Related test files and wrappers from cross-file analysis.
- Historical scan states from persisted artifacts.

Rules:

1. An enabled production flag is never automatically safe to remove.
2. If the correct surviving code path cannot be established from authoritative information, require the developer to select the desired final state explicitly; record that choice in the proposal.
3. Ambiguous constructs are reported, not transformed.
4. A proposal is scoped to one flag and one workspace at a time.

## 5. Conditional branch analysis

### 5.1 Supported patterns (PROPOSED registry, must be documented before implementation)

JavaScript / TypeScript (Tree-sitter grammars already available):

- `if (flags.hasFeature('x')) { ... } else { ... }`
- ternary `condition ? a : b`
- `&&` / `||` short-circuit guards tied to a resolved flag reference
- `switch` on a flag-derived value where the value is statically resolvable
- JSX conditional rendering where the condition maps to a resolved flag call

Java:

- `if (flags.isFeatureEnabled("x")) { ... } else { ... }`
- ternary expressions
- `getFeatureValue("x")` comparisons where the value is statically resolvable

### 5.2 Analysis output

```ts
interface BranchRegion {
  file: string;
  startLine: number; endLine: number;
  flagName: string;
  conditionSource: string;
  survivingPath: 'consequent' | 'alternate' | 'unknown';
  confidence: 'high' | 'medium' | 'low';
  unsupportedReason?: string;
}
```

- Nested conditions are analysed recursively; a parent that cannot be resolved marks descendants `unknown`.
- Multiple references to the same flag are grouped into one proposal.
- Affected functions/components and related tests are listed as evidence; they are not automatically edited unless covered by a registered transform.
- Unsupported syntax (computed names, callbacks with side effects, macros, annotation-driven frameworks) is reported as `unsupportedReason` and excluded from patch generation.

## 6. Cross-file analysis

- Build a reverse-reference index from persisted `FlagReference[]` for the workspace.
- Follow import/export edges where statically resolvable; identify wrappers from `flagdoctor.yaml` wrapper definitions and from Phase 1 reference resolution.
- Do not remove a helper, wrapper or shared component merely because one known reference disappeared; require all references to be accounted for or mark the region `unknown`.
- List related tests by naming convention and by AST references, not by guesswork.

## 7. Patch generation

- Only AST-aware edits from the registered patterns. No broad text substitution or regex rewriting.
- Each edit records: file path, byte offsets, original hash, new content, explanation, confidence, unresolved risks.
- Produce a unified diff and an impact summary (files changed, lines removed/added, regions left untouched).
- Patch artifacts are persisted with the proposal, not written to the working copy until approval.
- If any region is `unknown`, the proposal either excludes it or requires explicit developer acknowledgement per region.

## 8. Review, approval and application

- Developer opens a candidate, inspects each edit and the complete diff, and accepts/rejects individual edits.
- Applying requires explicit confirmation separate from approval of the proposal.
- Before apply: re-read each file, compare SHA-256 (or equivalent) against the recorded original hash, and abort on mismatch with a conflict report.
- Never overwrite unrelated user changes. Write atomically (temp file + rename) and preserve file permissions/line endings.
- Provide patch export (unified diff file) for external review.
- Rollback snapshot: store original contents of touched files in the proposal record with restricted access; provide a one-click rollback when no subsequent edits are detected.

## 9. Validation and recovery

After application, run only checks the user has configured/authorised:

- relevant test command(s), typecheck, language-specific compilation where available;
- re-scan for newly introduced unresolved references (FD006) and new FD001 findings;
- final `git diff` captured and shown;
- failures reported verbatim; never summarize a failed check as success;
- rollback offered automatically on failure, with explicit user action required.

Never execute arbitrary scripts from the scanned repository that were not explicitly configured by the workspace owner (preserves `CLAUDE.md` invariant).

## 10. Flagsmith cleanup issue integration

- `POST /api/v1/organisations/{pk}/github/create-cleanup-issue/` is VERIFIED as a path in the public swagger but documents **no response body** — behaviour is UNVERIFIED.
- Before integrating: verify request schema, permission requirements and response against a sandbox instance.
- Only create an issue when the developer explicitly requests it and after local cleanup is validated. Never delete the remote flag.

## 11. Backend and database additions

- Routes: `GET /api/v1/retirement/candidates`, `POST /proposals`, `GET /proposals/:id`, `POST /proposals/:id/accept|reject`, `POST /proposals/:id/apply`, `POST /proposals/:id/rollback`, `POST /proposals/:id/cleanup-issue`.
- Tables: `retirement_proposals`, `retirement_edits`, `retirement_validations`, `retirement_rollbacks`; foreign keys to `scans`, `workspaces`, `users`; audit events for every transition.
- Concurrency: row-level lock/version column on proposal application; conflict → 409.

## 12. Frontend

Reuse the shell and primitives; add:

- Retirement candidates list with evidence and confidence.
- Candidate detail: flag state, coverage, references, related files, risk signals.
- Branch analysis view: supported/unsupported regions and selected final state.
- Cleanup proposal page: per-edit accept/reject, full diff viewer, explanation and risk list.
- Apply confirmation, validation report, rollback control, patch export.
- Clear wording: "proposal", "candidate", "requires approval"; never "safe to delete".

## 13. Error handling

| Failure | Behavior |
|---|---|
| Coverage incomplete | Candidate not eligible; no proposal |
| Unsupported AST construct | Region excluded and reported, not guessed |
| Concurrent file modification | Abort apply, show conflict, preserve proposal |
| Validation command missing/unauthorised | Report as not run, not passed |
| Validation fails | Report exact output, offer rollback |
| Remote issue API unavailable | Report UNVERIFIED/failure; local work unaffected |
| Permission denied | 403; no patch generated for unauthorized workspace |

## 14. Tests (PROPOSED)

- `signals.test.ts` — evidence aggregation, enabled-production flag risk, missing history.
- `branches/jsTs.test.ts`, `branches/java.test.ts` — each supported pattern, nested/unknown, multiple references, JSX.
- `crossFile.test.ts` — import chains, wrappers, shared helper retention, related tests.
- `transform/patch.test.ts` — generated diff correctness, unsupported patterns rejected, deterministic output.
- `transform/apply.test.ts` — hash match, concurrent modification, atomic write, rollback.
- `validate.test.ts` — success/failure/command-not-run reporting, FD006 re-scan.
- API route tests — auth, authorization, conflicts, audit writes.
- Frontend tests — proposal review, diff rendering, apply confirmation.

## 15. Acceptance criteria

- [ ] Candidate eligibility requires complete coverage and evidence.
- [ ] Branch analysis covers documented JS/TS and Java patterns; unsupported code is reported, never transformed.
- [ ] Generated patch is AST-aware, reviewable, exportable and explained.
- [ ] Developer can accept/reject edits, then explicitly confirm application.
- [ ] Hash/concurrency checks prevent overwriting unrelated changes; rollback works.
- [ ] Validation runs real configured checks and reports real outcomes.
- [ ] Remote flag is never deleted automatically; cleanup issue only on explicit request and verified API.
- [ ] Frontend workflow integrated into the existing app shell.
- [ ] Tests, typecheck, lint, format check and build pass.
- [ ] `IMPLEMENTATION_STATUS.md` updated with commit hash.

## 16. Estimated remaining work

Very large: AST branch analysis for three languages, transform engine, safe apply/rollback, validation harness, API, DB, frontend and extensive tests. Requires user acceptance of scope before starting.
