# FlagDoctor — Implementation Blueprint

> **Documentation-only directory.** These files describe work to be done. Creating or reading them does not implement any feature, change any architecture decision, or authorize a phase to start.

## 1. Purpose

This directory is the single, phase-by-phase blueprint for expanding FlagDoctor from a diagnostic CLI and dashboard into a complete feature-flag lifecycle platform:

**DISCOVER → DIAGNOSE → RETIRE → GOVERN → PROTECT → MEASURE**

It exists so a coding agent can execute one phase at a time without re-deriving requirements from conversation history or silently downgrading a feature to a prototype.

## 2. Source-of-truth hierarchy

Read these before this directory, because they still define the current product and architecture:

1. `AGENTS.md` — persistent agent rules, npm workspaces, mandatory Git workflow.
2. `CLAUDE.md` — Claude Code instructions and architectural invariants.
3. `README.md` — current implemented status and commands.
4. `docs/PRODUCT_SPEC.md` — problem, rules FD001–FD007, explicit non-goals.
5. `docs/ARCHITECTURE.md` — package boundaries, scanner pipeline, target server mode.
6. `docs/DECISIONS.md` — D-001 … D-010, especially D-005, D-006, D-009, D-010.
7. `docs/ROADMAP.md` — Phase 0/1 complete, Phase 2+ proposed.

This directory is **additive planning documentation**. It does not replace or edit the above files. If it conflicts with an existing decision, the conflict is called out explicitly in `TECHNICAL_DECISIONS.md` and requires user approval before implementation.

## 3. Document index

| Document | Purpose |
|---|---|
| [`MASTER_PLAN.md`](./MASTER_PLAN.md) | Full A–D vision, architecture, principles, completion standards, overall acceptance criteria, risk register |
| [`PHASE_0_BASELINE.md`](./PHASE_0_BASELINE.md) | Verified repository state, existing inventory, dependency map, decisions requiring revision, prerequisites |
| [`PHASE_1_FD003.md`](./PHASE_1_FD003.md) | Scan coverage contract and cleanup-candidate rule FD003 |
| [`PHASE_2_BACKEND.md`](./PHASE_2_BACKEND.md) | Fastify backend, PostgreSQL, authentication, credential security, shared contracts, frontend integration |
| [`ONBOARDING_AND_INTEGRATIONS.md`](./ONBOARDING_AND_INTEGRATIONS.md) | User/project onboarding, Flagsmith token-first connection, GitHub/GitLab OAuth, local codebase selection, CLI device flow, multi-project model |
| [`PHASE_3_FLAG_RETIREMENT.md`](./PHASE_3_FLAG_RETIREMENT.md) | A — retirement intelligence, branch analysis, patch generation, review/application, validation |
| [`PHASE_4_GOVERNANCE.md`](./PHASE_4_GOVERNANCE.md) | B — segment/override reads, approval state machine, controlled execution, audit, Slack/Discord |
| [`PHASE_5_ANALYTICS.md`](./PHASE_5_ANALYTICS.md) | D — event contracts, ingestion, correlation, statistical analysis, dashboard |
| [`PHASE_6_PRODUCTION_POLICIES.md`](./PHASE_6_PRODUCTION_POLICIES.md) | C — environment identification, policy evaluator, typed confirmation, write gateway |
| [`PHASE_7_INTEGRATION_RELEASE.md`](./PHASE_7_INTEGRATION_RELEASE.md) | Cross-feature integration, security review, full test strategy, docs, demo, release gate |
| [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) | Phase tracker, feature checklists, blockers, test status, commit references |
| [`TECHNICAL_DECISIONS.md`](./TECHNICAL_DECISIONS.md) | Ratified decisions D-011/D-013/D-014, remaining proposals, trade-offs, open verification requirements |

## 4. Phase execution order and dependencies

```mermaid
graph TD
    P0[Phase 0 — Verified baseline] --> P1[Phase 1 — Coverage + FD003]
    P0 --> P2[Phase 2 — Backend, DB, Auth]
    P1 --> P7[Phase 7 — Integration & release]
    P2 --> P3[Phase 3 — A: Flag retirement]
    P2 --> P4[Phase 4 — B: Governance]
    P2 --> P5[Phase 5 — D: Analytics]
    P4 --> P6[Phase 6 — C: Production policies]
    P5 --> P6
    P3 --> P7
    P4 --> P7
    P5 --> P7
    P6 --> P7
```

| Order | Phase | Depends on | Why |
|---|---|---|---|
| 0 | Baseline and architecture | — | Establishes verified facts and decision changes before design work |
| 1 | Coverage + FD003 | 0 | CLI-only; no backend required |
| 2 | Backend, auth, persistence | 0 | Shared platform for B, C, D |
| 3 | A — Flag retirement | 2 | Needs git providers, identity and approval from Phase 2/4 boundary |
| 4 | B — Governance | 2 | Needs identity, persistence, approvals, audit |
| 5 | D — Analytics | 2 | Needs ingestion, storage, identity |
| 6 | C — Production policies | 4, 5 | Needs approvals and exposure information |
| 7 | Integration and release | 3, 4, 5, 6 | Final coherence, security and release gate |

Phase 1 is intentionally independent of the backend. Phase 6 intentionally comes after analytics because policy decisions may depend on exposure information.

## 5. How to use these documents

At the start of **every** implementation phase:

1. Read the phase document in this directory and the relevant sections of `MASTER_PLAN.md` and `TECHNICAL_DECISIONS.md`.
2. Inspect `git status`, the working tree, and the actual source files named in the document. Do not assume the inventory is still current.
3. Check `IMPLEMENTATION_STATUS.md`: all prerequisite phases must be `COMPLETE`; any `BLOCKED` item must be resolved or explicitly skipped by the user.
4. Estimate the **full** effort, list expected file changes, external dependencies, credentials and acceptance criteria.
5. D-011, D-013 and D-014 are approved; stop and ask for any remaining approval (for example D-015 or D-017). Approval never makes an UNVERIFIED Flagsmith API behavior verified. Do not implement a substitute.
6. Implement only that phase. Do not pull work from later phases.
7. Run typecheck, lint, format check, tests and build; fix failures caused by your changes.
8. Review `git status` and `git diff`; commit only when the phase acceptance criteria are met. Push per `AGENTS.md` and the user's current instructions.
9. Update `IMPLEMENTATION_STATUS.md` with the allowed status and commit reference, then write the required 15-item phase report.

If the complete phase is not feasible, **stop before starting it**, report the estimated remaining work, and wait for the user to decide whether to skip the whole feature. Never ship a prototype, dry-run, static UI, hardcoded result, fake approval, fake analytics or unvalidated patch and call it complete.

## 6. Document conventions

- **EXISTING** — verified present in the current working tree, with file path.
- **PROPOSED** — new module, route, table, contract or UI to be added.
- **UNVERIFIED** — an API capability, response shape or behavior that must be confirmed against a live Flagsmith instance before it is relied upon.
- **REQUIRES APPROVAL** — changes an existing decision in `docs/DECISIONS.md`.
- **COMPLETE / BLOCKED / NOT STARTED / SKIPPED / UNVERIFIED / IN PROGRESS** — allowed status vocabulary in `IMPLEMENTATION_STATUS.md`.
- File paths are relative to the repository root. Code identifiers use their current names.
- Mermaid diagrams describe intent and flow; they are not implementation artifacts.

## 7. Current task boundary

The task remains **documentation-only**: create and maintain these Markdown files and report them. On 2026-11-28 the user approved D-011, D-013 and D-014; those decisions were recorded in `docs/DECISIONS.md` and aligned here. No TypeScript, JavaScript, Java, JSON, YAML, CSS, HTML, database or configuration file is to be changed; no dependency is to be installed; no feature is to be implemented; no commit or push is to be made without explicit approval.
