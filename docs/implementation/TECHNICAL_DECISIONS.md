# Technical Decisions — Proposed and Required

> This document records **proposed** decisions for A–D. It does not change `docs/DECISIONS.md`. Items marked REQUIRES APPROVAL must be ratified by the user before implementation.

## 1. Decision status summary

| ID | Topic | Status | Note |
|---|---|---|---|
| D-001 … D-010 | Existing decisions | IN FORCE | See `docs/DECISIONS.md`; do not silently change |
| D-011 | Controlled write gateway | **REQUIRES APPROVAL** | New decision needed for Phase 6 |
| D-012 | Fastify backend | proposed | Consistent with existing architecture docs |
| D-013 | PostgreSQL + SQL migrations | proposed | Consistent with `CLAUDE.md` |
| D-014 | Session-cookie auth + RBAC | **REQUIRES APPROVAL** | Identity model choice |
| D-015 | Envelope encryption for org tokens | proposed | Implementation detail of D-006 |
| D-016 | Event ingestion keys, not org tokens | proposed | Scope separation for analytics |
| D-017 | Deterministic statistics in core | **REQUIRES APPROVAL** | Avoid new statistical dependency unless justified |
| D-018 | AST-aware patch transforms only | proposed | Enforces D-003 |
| D-019 | Existing SVG graph, no React Flow migration | proposed | Avoid unnecessary rewrite |
| D-020 | Defer Redis/BullMQ | proposed | Add only when async scans are actually required |

## 2. Changes to existing decisions

### 2.1 D-005 — Read-only Flagsmith access

Current: scans read configuration and never toggle/modify flags.

Proposed: **keep D-005 for scanning** and add D-011:

> Scans remain read-only. A separately authenticated, narrowly scoped change gateway may execute explicitly approved Flagsmith operations. It is never invoked by scanning, requires server-side policy evaluation and typed confirmation, and records every attempt in the audit log.

Rationale: C needs real enforcement, which requires a write path. Making scans write would violate the product promise and D-009. A separate gateway preserves diagnostic trust while enabling protection.

Alternatives considered:

1. **Browser extension / reverse proxy overlay** — avoids backend auth work but falls outside the repository architecture and cannot share identity/audit; rejected for an integrated product.
2. **Native Flagsmith change requests only** — useful where supported, but UNVERIFIED for segment overrides and does not provide typed confirmation/time policies of its own.
3. **Warning-only banner** — explicitly forbidden by the user's completion standard.

**REQUIRES USER APPROVAL before Phase 6.**

### 2.2 D-009 — Static analysis does not claim runtime truth

No change. Analytics must use observed events. Any Flagsmith exposure data is mapped through documented APIs; where the API is UNVERIFIED, do not infer exposure from configuration. Results from observational data are labelled association.

### 2.3 D-010 — Conservative diagnostics

No change; strengthen. FD003 candidates require the explicit coverage contract in `PHASE_1_FD003.md`. `partial`/`incomplete`/`cancelled` scans produce no candidates.

### 2.4 D-006 — Credentials never client-side

No change. Extend to new ingestion keys and webhook secrets: all server-side, hashed/encrypted at rest, never in the browser.

## 3. Backend architecture (D-012)

**Decision proposed:** Fastify in `packages/api`, because `docs/ARCHITECTURE.md` and `CLAUDE.md` already specify it and the package exists.

Structure: `routes → auth/RBAC middleware → domain services → repositories → PostgreSQL`; core is called by services, never the reverse.

Trade-offs:

- Fastify: fast, typed plugin model, good fit with strict TypeScript.
- Express/NestJS: larger ecosystems but new patterns and dependencies; not needed.
- Serverless functions: complicates long scans, WebSockets/SSE and transaction boundaries.

## 4. Database (D-013)

**Decision proposed:** PostgreSQL with explicit numbered SQL migrations and parameterised queries via a small typed client. JSONB for report artifacts (findings, coverage, snapshot, references) because the CLI report is already versioned JSON.

Trade-offs:

- SQL migrations: transparent, reviewable, no hidden schema generation.
- Prisma/Drizzle: convenient but add dependencies and abstraction; could be revisited if productivity demands it, with user approval.
- No ORM: more repository code, but full control over constraints and indexes.

Key constraints: workspace-scoped uniqueness, foreign keys, append-only audit, indexes on scan/audit/event time columns.

## 5. Authentication and authorization (D-014)

**Decision proposed:** invitation-based onboarding preferred over open registration for a sensitive multi-user tool; server-side opaque sessions in HttpOnly/Secure cookies; Argon2id password hashing (scrypt fallback if native dependency is undesirable); RBAC roles `owner/admin/member/viewer`.

Rationale: "second-person approval" requires trustworthy identities, and self-approval must be impossible. Frontend-only identity switching is forbidden.

Alternatives:

- JWT stateless sessions: simpler scaling but harder revocation; rejected for now.
- External IdP (OAuth/OIDC/SAML): strongest identity, but adds configuration and dependency; could be added later. Flagsmith's own swagger shows OIDC/SAML endpoints, but those are FlagSmith's users, not FlagDoctor's.
- Open registration: easier demo, weaker governance; require user approval if chosen.

**REQUIRES USER APPROVAL** for onboarding model and hashing choice.

## 6. Secret management (D-015)

**Decision proposed:** envelope encryption for organisation tokens and webhook secrets. Master key from `CREDENTIAL_ENCRYPTION_KEY` or a KMS; per-record data keys; store only ciphertext and a non-reversible fingerprint. Rotation and revocation endpoints; redaction everywhere.

Rationale: preserves D-006 while allowing server-side Flagsmith writes in Phase 6.

Alternatives: plaintext env-only token (simpler, no rotation, no multi-workspace support) — acceptable for CLI, insufficient for a multi-user server.

## 7. Analytics ingestion and storage (D-016)

- Scoped ingestion keys per workspace/environment, distinct from org tokens; hashed at rest; rotatable.
- Raw events in PostgreSQL with time indexes; partition by month when volume warrants; rollups for older windows.
- Retention and subject-deletion mechanisms; pseudonymous subject IDs; no raw PII.

Alternatives: dedicated time-series DB / warehouse (better at scale, more infra); defer until volume justifies it.

## 8. Statistical methods (D-017)

Implement deterministic algorithms in TypeScript: two-proportion z-test, Welch's t-test, confidence intervals, sample-size/MDE checks, SRM detection, multiple-comparison correction.

Rationale: reproducible, testable, no opaque dependency; matches "prefer deterministic, testable implementations" in `AGENTS.md`.

Alternatives: established stats library — acceptable only if vendored/deterministic and justified by correctness needs; **REQUIRES APPROVAL** before adding.

Guardrails: no significance below minimum sample; observational label unless randomisation is verified; assumptions displayed.

## 9. Patch generation (D-018)

AST-aware transforms from an explicit supported-pattern registry. Never regex-based text substitution. Each edit records original hash, offsets, explanation, confidence and risks. Apply only after hash/concurrency verification with explicit confirmation; rollback support.

Rationale: extends D-003 (AST is source of truth) and the Product Spec non-goal of automatic deletion.

## 10. Graph visualization (D-019)

Keep the existing custom SVG FlagRadar (`packages/web/src/services/radarService.ts`, `pages/FlagRadarPage.tsx`). `docs/ARCHITECTURE.md` mentions React Flow as a target, but migrating is a large rewrite with no functional gain for the current scope. Revisit only if interaction requirements exceed SVG capability.

## 11. Background jobs (D-020)

Defer Redis/BullMQ until scans become asynchronous or a long-running job is actually required. Start with synchronous, bounded scans through the API. This avoids operational dependencies while preserving the architecture's option to add them later.

## 12. Approval and audit architecture

- Approval state machine lives in `packages/api/src/domain/governance/` (Phase 4) and is reused by Phase 6, not copied.
- Requester/approver separation enforced server-side using authenticated user IDs.
- Audit is append-only at application and, where possible, database-role level; every sensitive transition writes an event.
- Slack/Discord callbacks use the same approval service after signature/nonce/identity verification.

## 13. Open questions requiring user decision

1. Ratify D-011 (write gateway) or skip the entire C feature. No warning-only substitute.
2. Choose onboarding: invitation-only or open registration; choose Argon2id vs scrypt.
3. Approve PostgreSQL + SQL migrations and the proposed env vars.
4. Confirm whether a Flagsmith sandbox token (read-only initially) can be supplied for live API verification.
5. Confirm Slack/Discord credentials availability; if absent, integrations will be mocked-tested and marked UNVERIFIED.
6. Confirm whether an event source/instrumented app exists for live analytics verification.
7. Decide if any of A/B/C/D should be **skipped entirely** before its phase begins, given full-effort estimates.

## 14. Non-negotiable preserved constraints

- npm workspaces only; no pnpm.
- Core framework-independent and shared by CLI/API/CI.
- Organisation tokens never in browser code or logs.
- Static findings never presented as runtime truth.
- No automatic flag deletion or patch application.
- No production mutation in tests; no fabricated test results.
- No silent downgrade of a feature to a prototype.
