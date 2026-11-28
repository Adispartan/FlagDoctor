# Phase 7 — Complete Product Integration and Release Hardening

**Goal:** A, B, C and D work together as one coherent application. No disconnected demonstration pages, no feature treated as complete in isolation, and no claim of release readiness without full verification.

**Depends on:** Phases 3, 4, 5 and 6 (or an explicit user decision to skip a whole feature). Skipping a feature must not break previously completed phases.

## 1. Cross-feature integration

| Integration | Required behavior | Evidence to produce |
|---|---|---|
| Retirement → scanner | FD003/candidates and patches use existing `FlagReference` evidence and coverage | tests + sample report |
| Governance → identity | approvals use Phase 2 users/RBAC; requester ≠ approver | test with two identities |
| Policies → governance | `REQUIRE_APPROVAL` uses the Phase 4 approval service | route test + audit record |
| Analytics → policies | exposure/metric data feeds thresholds; missing data → higher caution | evaluator test with missing metric |
| Audit → governance + policies | all decisions/attempts recorded append-only | audit query test |
| Workspaces/env isolation | all modules use the same mapping (D-008) | cross-workspace negative tests |
| Frontend → backend | all pages consume real API data | no hardcoded operational data |

```mermaid
flowchart TB
    SCAN[Scanner + FD003] --> RET[A: Retirement]
    RET --> AUDIT[Audit]
    GOV[B: Governance approvals] --> AUDIT
    POL[C: Policies] --> GOV
    AN[D: Analytics] --> POL
    GOV --> EXEC[Controlled write gateway]
    POL --> EXEC
    AUDIT --> UI[Unified dashboard]
    RET --> UI
    GOV --> UI
    POL --> UI
    AN --> UI
```

## 2. Frontend integration

- Preserve the existing design system, app shell, grouped navigation, theme support and responsive layout.
- Add navigation entries for retirement, approvals, policies and analytics inside the shell; do not create standalone demo pages.
- Reuse `components/app/ui.tsx` primitives; extract shared pieces only where duplication is real, not for cosmetic refactoring.
- Every page shows real loading/empty/error/auth states.
- Keep all illustrative landing-page content labelled as illustrative; never mix it with real operational data.

## 3. Security review (required checklist)

- [ ] Credential encryption at rest; org tokens never in browser, logs, errors or fixtures.
- [ ] Session management: expiry, revocation, rotation on login, HttpOnly/Secure cookies.
- [ ] CSRF protection on all cookie-authenticated mutations, including webhooks and writes.
- [ ] XSS prevention: no unsafe HTML injection; diff viewer renders text safely.
- [ ] SQL injection: parameterised queries only.
- [ ] Input validation: Zod at every boundary; file paths normalised; no traversal.
- [ ] Rate limiting: auth, ingestion, approval interactions.
- [ ] Webhook verification: Slack/Discord signatures, replay protection.
- [ ] Event ingestion abuse: payload limits, key scoping, revocation.
- [ ] Audit integrity: append-only, restricted DB permissions.
- [ ] Patch safety: hash checks, concurrency detection, scoped file writes, rollback.
- [ ] Write idempotency: no duplicate mutations on retry.
- [ ] Environment isolation across workspaces and aliases.
- [ ] Least privilege for Flagsmith tokens; scoped credential for gateway.
- [ ] No production mutation in any test.

## 4. Testing strategy

### 4.1 Required coverage

| Area | Cases |
|---|---|
| Retirement | complete/incomplete coverage, dynamic refs, branch analysis per language, patch generation, hash conflicts, apply/rollback, test failures |
| Governance | snapshot diff, all approval transitions, self-approval, unauthorized approver, expiry, duplicate/conflicting decisions, signed callbacks, failed remote execution |
| Policies | env restrictions, rollout thresholds, timezone/blackout boundaries, typed confirmation, approval enforcement, concurrency, failed mutations |
| Analytics | ingestion, deduplication, cohort matching, statistical calculations, CIs, SRM, invalid/insufficient data, time windows |
| Overall | auth, API authorization, DB integration, credential protection, scanner regressions, build/deployment |

### 4.2 Commands to run (from repository root)

```bash
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run build
npm run web:build
```

`npm run test` must include all new unit and integration tests. Integration tests require a disposable PostgreSQL database and injected fake Flagsmith `fetchImpl`. Live Flagsmith checks happen only in an isolated sandbox with a user-provided token and are reported separately as VERIFIED or UNVERIFIED.

Never report a command as passing unless it was actually executed with a successful exit code.

## 5. Documentation updates (required at this phase)

- `README.md` — current status, setup, commands, real capabilities.
- `docs/PRODUCT_SPEC.md` — retirement/governance/policy/analytics behavior and non-goals.
- `docs/DECISIONS.md` — confirm ratified D-011/D-013/D-014 remain accurate and record any later changes.
- `docs/ROADMAP.md` — updated phase statuses.
- `docs/ARCHITECTURE.md` — API, DB, gateway, analytics and notification flows.
- `docs/implementation/IMPLEMENTATION_STATUS.md` — final statuses and commits.
- New: API reference, database setup and migrations, env var reference, Slack/Discord setup, Flagsmith setup, analytics instrumentation guide, retirement workflow guide, production policy configuration guide, local development/deployment guide.

## 6. Final demonstration scenarios

All data must be real or explicitly labelled sample data.

1. **Retire a flag:** identify candidate with coverage evidence → generate patch → review diff → approve → apply → run validation → show rollback availability.
2. **Govern an override:** create segment override request as user A → approve/reject as user B → verify executed state → show audit trail. Demonstrate a blocked self-approval.
3. **Block a risky production change:** attempt a high-risk toggle → show policy decision (deny or require steps) → typed confirmation → distinct approver → successful execution through gateway → show audit.
4. **Measure outcomes:** import or instrument clearly labelled exposure and outcome events → select metric/window → show exposure counts, effect size, CI, warnings and observational label.

## 7. Release acceptance criteria

- [ ] Each included feature meets its own phase acceptance criteria.
- [ ] Any skipped feature was skipped by explicit user decision and did not break existing features.
- [ ] Cross-feature integration table verified.
- [ ] Security checklist complete.
- [ ] Full command set in §4.2 passes with real output recorded.
- [ ] Documentation updated; no drift between README and implementation.
- [ ] Demonstration scenarios executed with truthful data labelling.
- [ ] `IMPLEMENTATION_STATUS.md` contains commit references and final statuses.

## 8. Consolidated implementation matrix

Populate at release time in `IMPLEMENTATION_STATUS.md`:

| Capability | Status | Frontend | Backend | Persistence | Integration | Tests | Docs |
|---|---|---|---|---|---|---|---|
| A — Retirement | to be filled | | | | | | |
| B — Governance | to be filled | | | | | | |
| C — Policies | to be filled | | | | | | |
| D — Analytics | to be filled | | | | | | |

Do not mark any cell complete without evidence (commit hash, test command result, live verification note).

## 9. Estimated remaining work

Medium-to-large integration and hardening effort after all features are individually complete. It is not a substitute for any missing feature; if a feature is skipped, this phase verifies the remaining product, not an empty shell.
