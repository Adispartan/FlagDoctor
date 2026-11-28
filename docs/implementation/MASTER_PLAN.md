# FlagDoctor — Complete Development Master Plan

## 1. Mission

Expand FlagDoctor into a complete, integrated feature-flag lifecycle intelligence and management platform built around Flagsmith:

**DISCOVER → DIAGNOSE → RETIRE → GOVERN → PROTECT → MEASURE**

| Capability | Letter | End state |
|---|---|---|
| Intelligent Flag Retirement Engine | A | Eligible flags are identified, safe code paths are reasoned about, real patches are generated, reviewed, applied and validated |
| Segment Override Governance | B | Segment overrides are read, snapshotted, diffed, approved by a distinct authenticated user, executed through a controlled path and audited |
| Production Safety Policies | C | Risky changes through FlagDoctor's own write gateway cannot bypass policy, typed confirmation, approval and audit |
| Exposure and Outcome Analytics | D | Real application events are ingested, joined to exposure, analysed with transparent statistics and shown in a dashboard |

The frontend is largely complete. The work is backend, data, business logic, security, integrations, tests and documentation.

**Priority is complete implementations, not MVPs or prototypes.** A capability that cannot be completed must not be started with the intention of leaving its core functionality unfinished. All four capabilities A, B, C and D remain in development scope at full depth; none may be skipped, prototyped or reduced without a new explicit user decision. Stop, estimate the full work and ask the user only about scheduling or a new scope decision.

## 2. Architecture overview

```mermaid
flowchart TB
    CLI[CLI / CI<br/>packages/cli] --> CORE
    WEB[React dashboard<br/>packages/web] --> API
    API[Fastify service<br/>packages/api] --> CORE
    API --> DB[(PostgreSQL)]
    API --> QUEUE[(Redis / BullMQ<br/>when required)]
    CORE[@flagdoctor/core<br/>scanner, rules, snapshot, graph]
    CORE --> FS[(Local / GitHub / GitLab sources)]
    CORE --> FSAPI[Flagsmith Admin API<br/>read + controlled write]
    API --> FSAPI
    API --> NOTIFY[Slack / Discord<br/>verified callbacks]
    API --> EVENTS[Event ingestion<br/>+ analytics store]
```

Invariants carried forward from `docs/ARCHITECTURE.md` and `CLAUDE.md`:

1. `@flagdoctor/core` remains the single diagnostic engine for CLI, dashboard/API and CI.
2. Core stays framework-independent: no Fastify, React, Ink, database client or webhook SDK inside core.
3. Source access stays behind `SourceProvider`; local is EXISTING, GitHub/GitLab are PROPOSED.
4. Flagsmith access stays behind the adapter/normalization layer; raw DTOs remain private.
5. Keyword/prefilter never produces evidence; Tree-sitter AST extractors remain the source of truth for references.
6. Scans never execute repository code.
7. Rule logic is never duplicated in the UI.
8. Organisation API tokens remain server-side/local; the browser never receives them (D-006).

## 3. Existing foundation to reuse (verified)

| Area | EXISTING implementation | Reuse in |
|---|---|---|
| Scanning | `packages/core/src/scan/Scanner.ts`, `parser.ts`, `prefilter.ts`, `extractors/jsTs.ts`, `extractors/java.ts`, `constants.ts`, `sdkPatterns.ts` | A, FD003 |
| Source access | `packages/core/src/source/LocalProvider.ts`, `gitignore.ts`, `SourceProvider.ts` | FD003, A |
| Flagsmith reads | `packages/core/src/flagsmith/client.ts`, `FlagsmithAdapter.ts`, `discovery.ts`, `normalize.ts`, `dto.ts`, `errors.ts` | B, C, D |
| Rules | `packages/core/src/rules/evaluate.ts` (FD001/2/4/6), stable hashed IDs | FD003, C |
| Contracts | `packages/shared-types/src/index.ts` Zod schemas; `FlagReference`, `FlagSnapshot`, `Finding`, `ScanReport`, config | All |
| Reports | `packages/core/src/report/json.ts`, `terminal.ts` | FD003, A |
| CLI | `packages/cli/src/index.ts`, `setup.ts` | FD003, A |
| Web | `packages/web/src/App.tsx`, `components/app/AppShell.tsx`, `components/app/ui.tsx`, `theme/*`, `services/*` | All |
| Flag graph | `packages/web/src/services/radarService.ts` + `pages/FlagRadarPage.tsx` | A, D |

NOT EXISTING: Fastify server, database, migrations, authentication, identity, approvals, audit persistence, policy engine, write gateway, analytics ingestion, statistics, GitHub/GitLab providers, patch generation.

## 4. Technology and infrastructure requirements

### 4.1 Established stack (do not change without approval)

- npm workspaces, Node 22.12+, strict TypeScript, Vitest, ESLint, Prettier.
- Core: `web-tree-sitter`, `tree-sitter-wasm`, `ignore`, `yaml`, `zod` (via shared-types).
- CLI: `commander`, `ink`, React.
- Web: React 19, Vite, React Router, Three.js, GSAP.
- `@flagdoctor/api` currently depends only on `@flagdoctor/core`.

### 4.2 Planned additions and approval status (see `TECHNICAL_DECISIONS.md`)

| Need | Proposed choice | Status |
|---|---|---|
| HTTP server | Fastify, typed routes with Zod validation | PROPOSED, matches `ARCHITECTURE.md` |
| Database | PostgreSQL with SQL migrations | APPROVED (D-013) |
| Background jobs | Redis + BullMQ only when scans become asynchronous | PROPOSED, deferred until required |
| Auth | Invitation-based registration with initial workspace owner, Argon2id, opaque server-side sessions in secure `HttpOnly` cookies, CSRF protection, RBAC | APPROVED (D-014) |
| Flagsmith writes | Narrow server-side write gateway for explicitly authorized operations; never used by scans | APPROVED (D-011); D-005 still governs scans |
| Secret storage | Envelope encryption, master key from environment/KMS, never in DB plaintext | REQUIRES APPROVAL |
| Analytics stats | Deterministic TypeScript implementations of two-proportion z, Welch t, CIs, power/sample checks | REQUIRES APPROVAL |
| Patch generation | AST-aware transforms only, explicit supported-pattern registry | PROPOSED |
| Graph UI | Existing custom SVG is EXISTING; React Flow in `ARCHITECTURE.md` is optional, not required | REQUIRES APPROVAL if changing |

### 4.3 Required environment variables (names only; no values)

```text
FLAGSMITH_TOKEN=                 # EXISTING, secret, server/local only
FLAGSMITH_BASE_URL=              # EXISTING, hosted or self-hosted
DATABASE_URL=                    # APPROVED Phase 2 (D-013)
SESSION_SECRET=                  # APPROVED Phase 2 (D-014)
CREDENTIAL_ENCRYPTION_KEY=       # PROPOSED Phase 2 (or KMS equivalent)
SLACK_SIGNING_SECRET=            # PROPOSED Phase 4
SLACK_BOT_TOKEN=                 # PROPOSED Phase 4
DISCORD_PUBLIC_KEY=              # PROPOSED Phase 4
DISCORD_BOT_TOKEN=               # PROPOSED Phase 4
EVENT_INGESTION_TOKEN=           # PROPOSED Phase 5 (scoped, not org token)
```

Never commit values. `.env.example` must stay blank. The organisation token must never reach the browser.

## 5. Phase dependencies and gates

```mermaid
graph LR
    P0[0 Baseline] --> P1[1 FD003]
    P0 --> P2[2 Platform]
    P1 --> G1{Gate:<br/>coverage + rule tests}
    P2 --> G2{Gate:<br/>auth + persistence}
    G1 --> P3[3 Retirement]
    G2 --> P3
    G2 --> P4[4 Governance]
    G2 --> P5[5 Analytics]
    P4 --> P6[6 Policies]
    P5 --> P6
    P3 --> P7[7 Release]
    P4 --> P7
    P5 --> P7
    P6 --> P7
```

A phase may not start until its prerequisites are `COMPLETE`. A phase may not be marked `COMPLETE` until every acceptance criterion in its document is satisfied and the full verification suite passes.

## 6. Development principles

1. Reuse before adding. Do not rewrite the scanner, adapter or UI shell.
2. Keep package boundaries: CLI/web/API call core; core never imports them.
3. Validate all external input with Zod at boundaries.
4. Prefer deterministic, testable logic; no fabricated results.
5. Never expose organization tokens to the browser or logs.
6. Never confuse static references with runtime exposure.
7. Never auto-delete flags or auto-apply patches without explicit developer approval.
8. Never test production mutations. Use mocks or an isolated sandbox instance.
9. Do not weaken D-006. D-011 authorizes only a narrowly scoped, explicit server-side write path; D-005 still governs scans. Any further change to D-005/D-009/D-010 requires a new documented approval.
10. Preserve existing work and uncommitted changes; inspect Git before every phase.
11. Avoid unnecessary dependencies.
12. No partial substitutes: prototype ≠ feature, notification ≠ approval, chart ≠ analytics, dry-run ≠ enforcement.

## 7. Definition of COMPLETE (applies to every feature)

A feature is COMPLETE only when all of the following are true:

- [ ] Frontend workflow works end to end against real backend data.
- [ ] Backend workflow works with real persistence.
- [ ] Underlying data is real, validated and correctly persisted.
- [ ] External integrations work against documented APIs (live verification recorded, or explicitly marked UNVERIFIED with reason).
- [ ] Authentication and authorization are implemented and tested.
- [ ] Normal, invalid, unauthorized and failure paths are handled.
- [ ] Tests cover normal, invalid and failure scenarios.
- [ ] Existing features remain functional (no regressions).
- [ ] Documentation and configuration instructions are updated.
- [ ] Typecheck, lint, format check, unit/integration tests and production build pass.

If any box is unticked, the status is not `COMPLETE`.

## 8. Overall product acceptance criteria

1. A developer can identify a cleanup candidate with explicit coverage evidence and generate/apply a reviewed patch with validation and rollback (A).
2. A distinct authenticated user can approve or reject a segment override request; the change is executed exactly as approved and recorded immutably (B).
3. A risky production change through FlagDoctor's gateway cannot proceed without the required policy decisions, confirmation and approval (C).
4. Real or clearly labelled sample events can be imported, joined to exposure and analysed with reproducible, transparent statistics (D).
5. All four capabilities share one identity model, workspace/environment isolation, audit model and app shell.
6. Full test suite, build and documentation are green at release.

## 9. Cross-cutting concerns

| Concern | Owner phase | Notes |
|---|---|---|
| Identity and RBAC | 2 | Requester ≠ approver enforced in 4 and 6 |
| Credential encryption | 2 | Org tokens server-side only |
| Audit records | 2 foundation, 4/6 writers | Append-only; ordinary users cannot edit/delete |
| Environment mapping | EXISTING config, extended in 2 | Never infer environment from branch name (D-008) |
| Full snapshot artifact | 2 | Required for comparison, retirement and governance |
| Notifications | 4, 6 | Signed callbacks, replay protection |
| Statistics | 5 | Assumptions and limitations always displayed |
| File access boundaries | 1, 3, 7 | No path traversal; hash checks before patch apply |

## 10. Risk register (planning level)

| Risk | Affected | Mitigation |
|---|---|---|
| FD003 false positives from incomplete coverage | 1 | Explicit coverage contract and gating; conservative confidence |
| Patch corrupts user files | 3 | Hash/concurrency checks, dry-run diff, explicit approval, rollback |
| Approval authority is fake | 4 | Real identity, requester/approver separation, signed callbacks |
| Flagsmith segment/change-request API misunderstandings | 4 | Verify against swagger and live sandbox; mark UNVERIFIED until then |
| Statistics imply causality | 5 | Label observational results; show assumptions, CI, sample-size checks |
| Write gateway mistaken for universal enforcement | 6 | Document boundary; detect external changes via audit |
| Auth/persistence scope explosion | 2 | Estimate fully before starting; ask user if infeasible |
| README/ROADMAP drift | 7 | Final docs phase updates all canonical docs |

## 11. Verification policy

- Automated tests are offline and credential-free by default.
- Live Flagsmith tests require a user-supplied token in an isolated sandbox project/environment and must never be run against production.
- D-011 approval is not API verification. Every behavior marked UNVERIFIED in `PHASE_0_BASELINE.md` §7 remains a verification requirement; swagger path existence is not proof of shapes, permissions, edition limits or write semantics.
- Never print, store or commit tokens. Report only that a live check succeeded or failed.
- Report exact commands and real outcomes. Do not claim a check passed if it was not run.
