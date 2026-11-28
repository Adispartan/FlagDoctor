# FlagDoctor — Implementation Status Tracker

> Update this file after every phase. Statuses must reflect verified reality, not intent.

## 1. Status vocabulary

| Status | Meaning |
|---|---|
| `NOT STARTED` | No implementation work has begun |
| `IN PROGRESS` | Work has begun but acceptance criteria are not all met |
| `BLOCKED` | Prerequisite, credential or approval missing |
| `COMPLETE` | Every acceptance criterion in the phase document is met and verification passed |
| `SKIPPED` | User explicitly decided to omit the entire feature |
| `UNVERIFIED` | Code exists but required live/external verification has not been performed |

## 2. Phase tracker

| Phase | Document | Status | Prerequisite | Blocker | Commit |
|---|---|---|---|---|---|
| 0 — Baseline & architecture | [`PHASE_0_BASELINE.md`](./PHASE_0_BASELINE.md) | `IN PROGRESS` | none | sandbox API verification; phase estimates | — |
| 1 — Coverage + FD003 | [`PHASE_1_FD003.md`](./PHASE_1_FD003.md) | `NOT STARTED` | Phase 0 gates closed | none | — |
| 2 — Backend, auth, DB | [`PHASE_2_BACKEND.md`](./PHASE_2_BACKEND.md) | `NOT STARTED` | Phase 0 | PostgreSQL instance provisioning (decisions D-013/D-014 approved) | — |
| 3 — A: Flag retirement | [`PHASE_3_FLAG_RETIREMENT.md`](./PHASE_3_FLAG_RETIREMENT.md) | `NOT STARTED` | Phases 1, 2 | git provider credentials (for full workflow) | — |
| 4 — B: Governance | [`PHASE_4_GOVERNANCE.md`](./PHASE_4_GOVERNANCE.md) | `NOT STARTED` | Phase 2 | sandbox Flagsmith verification; Slack/Discord credentials for live delivery | — |
| 5 — D: Analytics | [`PHASE_5_ANALYTICS.md`](./PHASE_5_ANALYTICS.md) | `NOT STARTED` | Phase 2 | real event source for live verification | — |
| 6 — C: Production policies | [`PHASE_6_PRODUCTION_POLICIES.md`](./PHASE_6_PRODUCTION_POLICIES.md) | `NOT STARTED` | Phases 4, 5 | sandbox write credentials and endpoint verification (D-011 approved) | — |
| 7 — Integration & release | [`PHASE_7_INTEGRATION_RELEASE.md`](./PHASE_7_INTEGRATION_RELEASE.md) | `NOT STARTED` | Phases 3–6 or explicit skips | final verification | — |

Phase 0 is `IN PROGRESS` because this documentation-only task produced the baseline record. D-011, D-013 and D-014 were approved on 2026-11-28, but sandbox API verification and phase-estimate acceptance remain open. It must not be marked `COMPLETE` until those gates are closed. All four capabilities A, B, C and D remain in full development scope; no phase may be marked `SKIPPED` or reduced to a prototype without a new explicit user decision.

## 3. Feature completion checklists

### A — Intelligent Flag Retirement Engine

- [ ] Coverage contract + FD003 (Phase 1)
- [ ] Evidence aggregation and risk signals
- [ ] Branch analysis JS/TS/Java with explicit supported patterns
- [ ] Cross-file analysis with wrappers and shared helpers
- [ ] AST-aware patch generation and unified diff
- [ ] Per-edit review, explicit apply confirmation
- [ ] Hash/concurrency checks, atomic apply, rollback
- [ ] Real validation runs and truthful reporting
- [ ] Cleanup issue integration only after verified API and explicit request
- [ ] Frontend workflow in app shell
- [ ] Tests and docs

### B — Segment Override Governance

- [ ] Segment/override typed API integration verified in sandbox
- [ ] Immutable snapshots and change detection
- [ ] Approval state machine with requester/approver separation
- [ ] Controlled execution with conflict/idempotency handling
- [ ] Append-only audit, external-change detection
- [ ] Slack integration with verified signatures and identity mapping
- [ ] Discord integration with verified signatures and identity mapping
- [ ] Frontend inbox/detail/audit/config pages
- [ ] Live delivery status recorded truthfully
- [ ] Tests and docs

### C — Production Safety Policies

- [x] D-011 approved and canonical decision docs updated (2026-11-28)
- [ ] Environment identification (text + colour + icon)
- [ ] Policy schema + deterministic evaluator
- [ ] Risk classification and missing-data handling
- [ ] Time/blackout rules with timezones
- [ ] Typed confirmation tokens
- [ ] Distinct-user approval reuse
- [ ] Controlled write gateway with freshness and idempotency
- [ ] Audit and alerts
- [ ] Enforcement boundary documented
- [ ] Write tests only against mocks/sandbox
- [ ] Tests and docs

### D — Exposure and Outcome Analytics

- [ ] Event contracts and validation
- [ ] Authenticated, idempotent, rate-limited ingestion
- [ ] CSV/JSON import with per-row errors
- [ ] Documented instrumentation using evaluated variants
- [ ] Storage, indexes, retention, deletion
- [ ] Cohort-safe correlation engine
- [ ] Statistics: proportions, Welch t, CIs, sample checks, SRM, multiple comparisons
- [ ] Observational labelling and limitation display
- [ ] Dashboard from persisted reports only
- [ ] Tests and docs

## 4. Dependencies and blockers

```mermaid
graph LR
    DECISIONS[Approved: D-011, D-013, D-014] --> P2[Phase 2]
    P2 --> P3[Phase 3 A]
    P2 --> P4[Phase 4 B]
    P2 --> P5[Phase 5 D]
    P4 --> P6[Phase 6 C]
    P5 --> P6
    SANDBOX[Flagsmith sandbox token] --> VERIFY[API verification]
    VERIFY --> P4
    VERIFY --> P6
    CREDS[Slack/Discord credentials] --> P4
    EVENTS[Real event source] --> P5
    GIT[Git provider credentials] --> P3
```

| Blocker | Impact | Resolution owner |
|---|---|---|
| PostgreSQL instance not provisioned | Phase 2 cannot start despite approved D-013/D-014 | user/infrastructure |
| No Flagsmith sandbox | segment/override/write integration remains UNVERIFIED; D-011 approval does not verify endpoint behavior | user supplies isolated credentials |
| D-015 not ratified | project-level OAuth/Organisation token storage cannot be implemented | user |
| GitHub/GitLab OAuth credentials and redirect URIs not supplied | codebase OAuth onboarding remains UNVERIFIED | user |
| No Slack/Discord credentials | live notification delivery UNVERIFIED; mocked tests still possible | user |
| No real event source | live analytics UNVERIFIED; clearly labelled sample data only | user/instrumented app |
| No git provider credentials | retirement PR/diff workflow limited to local working copy | user |

## 5. Tests and validation status

### 5.1 Prior verification (from repository audit, not re-run during documentation task)

| Command | Recorded result |
|---|---|
| `npm run typecheck` | passed across all five workspaces |
| `npm run lint` | passed |
| `npm run test` | 24 test files, 142 tests passed |
| `npm run format:check` | passed |
| `npm run build` | not run in that audit (would write artifacts) |

### 5.2 This documentation task

- Only Markdown files under `docs/implementation/` were created.
- On 2026-11-28 the ratified decisions were recorded in `docs/DECISIONS.md` and the relevant Markdown files under `docs/implementation/` were aligned. No source, config, test or feature implementation was changed; no test, build, lint or typecheck command was run for this documentation update.
- No live Flagsmith integration has been verified at any point; all API tests use mocked `fetchImpl`. Approval of D-011 did not verify any endpoint behavior.
- On 2026-11-28 the user selected a design direction for two-level onboarding, OAuth codebase integrations, a CLI device flow and multiple projects, then requested implementation. Initial API, web and CLI code was added with a PostgreSQL migration and migration runner; see `ONBOARDING_AND_INTEGRATIONS.md` §11. Verification run: `npm run build`, `npm run lint`, `npm test` (201 tests), `npm run web:build`. No live OAuth credentials or database were used, D-015 remains unratified, and phase statuses are unchanged.
- On 2026-11-28 the user requested schema migration plus basic signup/login followed by user onboarding. The migration is applied to the configured Neon database (15 tables, migration recorded). Added `POST /api/v1/auth/signup` (user + first workspace atomically, Argon2id, session), wired the web signup page and kept invitation acceptance; both signup and login navigate to `/onboarding/user`. Fixed row IDs to UUIDs (the previous base64url IDs were rejected by Postgres). Verification: `npm run typecheck`, `npm run lint`, `npm test` (203 tests), `npm run build`, `npm run web:build`, plus a live signup → me → login → logout round trip against the configured database using a temporary account that was deleted. `npm run format:check` still reports pre-existing CRLF differences in 132 files (including `AuthPages.tsx` before this change); no new style differences were introduced. Direct self-registration extends ratified D-014 and needs explicit ratification; D-015 and live OAuth remain unratified/unverified. A follow-up wired both landing-page "Get Started" CTAs to `/signup` while signed out (or while the session is still being checked) and to `/onboarding/user` once `AuthProvider` resolves a valid session from `/auth/me`; login/signup update that state immediately. Verified with `npm run typecheck`, `npm test` (205 tests), `npm run lint`, `npm run build` and `npm run web:build`. CORS was then enabled with `@fastify/cors` for credentialed requests from the configured `WEB_ORIGIN` only (preflight and cross-origin tests added), and `npm run api:dev` now starts the API through `nodemon`. Verification: `npm test` (206 tests), `npm run typecheck`, `npm run lint`, `npm run build`, and a live `npm run api:dev` startup on a spare port. The app header now has a workspace-grouped project switcher and an inline new-project form; switching persists the choice and remounts route pages so every dashboard reads the new project. `selectActiveProject()` unit tests were added. Verification: web typecheck, targeted ESLint, `web:build`, and the full suite with `npx vitest run --pool=threads --maxWorkers=2` (45 files / 271 tests passed); the default fork pool OOMs on this machine under the current number of test files.

### 5.3 Per-phase validation record (fill at phase completion)

| Phase | Typecheck | Lint | Format | Tests | Build | Live verification |
|---|---|---|---|---|---|---|
| 0 | — | — | — | — | — | swagger paths only |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |
| 6 | | | | | | |
| 7 | | | | | | |

## 6. Commit references

- Baseline tip at documentation time: `1614320 Fronend updated` on `feat/flagdoctor-cinematic-homepage`; working tree clean before this task.
- Documentation files from the original documentation task and the 2026-11-28 decision update: uncommitted; the user's standing instruction forbids commits without explicit approval.
- Fill the commit hash for each phase in §2 after the phase is committed and verified.

## 7. Update protocol

After each phase:

1. Set the phase status using only the allowed vocabulary.
2. Add the commit hash and real command results.
3. Tick feature checklist items that are actually satisfied.
4. Record any new blocker or UNVERIFIED external capability.
5. Never downgrade a phase to a prototype and mark it complete; if scope is reduced, the user must explicitly skip the feature and the status must be `SKIPPED`.
