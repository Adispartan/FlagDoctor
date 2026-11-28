# FlagDoctor — Engineering Decisions

This file records decisions that should remain stable unless explicitly revisited.

**Development scope:** Capabilities A (retirement), B (governance), C (production policies) and D (analytics) all remain in scope at full implementation depth. None may be downgraded to a prototype or reduced MVP without a new explicit user decision.

## D-001 — One shared diagnostic engine

**Decision:** CLI, API/dashboard and CI use the same `@flagdoctor/core` engine.

**Reason:** Prevent different surfaces from producing inconsistent findings.

## D-002 — TypeScript monorepo

**Decision:** Use Node.js and TypeScript for the backend and shared core; React + TypeScript for the dashboard; Commander + Ink for the CLI.

**Reason:** This is the selected detailed architecture and keeps the primary implementation language consistent.

## D-003 — AST is the source of truth

**Decision:** Use keyword/regex scanning only as a prefilter. Use Tree-sitter and SDK-specific AST extractors for high-confidence references.

**Reason:** Text matching alone produces false positives and cannot reliably resolve call arguments or source locations.

## D-004 — LLM is optional and non-authoritative

**Decision:** LLM resolution is off by default, limited to unresolved snippets, explicitly opt-in, labelled low confidence and never allowed to block CI.

**Reason:** Avoid hallucinated flag names, privacy surprises and nondeterministic CI results.

## D-005 — Read-only Flagsmith access for scans

**Decision:** Initial Flagsmith integration reads configuration through the Admin API. Scanning does not toggle or modify flags.

**Reason:** The product diagnoses code/configuration consistency; it is not a release-management control panel.

**Scope note:** D-005 continues to govern all scans and diagnostic reads. It is not weakened by D-011; the two decisions apply to separate execution paths.

## D-006 — Credentials are never client-side

**Decision:** Organisation API tokens remain in local secure environment/credential storage or server-side encrypted storage. They are never sent to React/browser code or written to `flagdoctor.yaml`.

## D-007 — Local repository first

**Decision:** Build and validate a local source provider before GitHub/GitLab providers.

**Reason:** It enables a complete scanner workflow without OAuth/apps/webhooks and keeps the first MVP tractable.

## D-008 — Explicit environment mapping

**Decision:** Repository branches and Flagsmith environments are mapped explicitly. Do not assume branch names correspond to environment names.

## D-009 — Static analysis does not claim runtime truth

**Decision:** Dependency edges show detected source references, not runtime traffic. Scan history records observed scanner states, not proof of deployments or user exposure.

## D-010 — Conservative diagnostic semantics

**Decision:** Disabled flags are not errors by themselves. Environment differences are informational until policy says otherwise. Unreferenced flags are cleanup candidates only when scan coverage is complete.

## D-011 — Narrowly scoped, server-side Flagsmith write gateway (APPROVED 2026-11-28)

**Decision:** Scans remain read-only under D-005. A separately authenticated, server-side, narrowly scoped write gateway may execute **explicitly authorized** Flagsmith operations outside the scan path. Gateway operations require server-side authorization and policy evaluation, typed confirmation and distinct-user approval where required, a separately scoped credential, re-fetch/freshness checks and an append-only audit record of every attempt. The gateway is never invoked by scanning or by diagnostic rules.

**Reason:** Capability C requires real enforcement of production-safety policies. Putting writes in the scan path would destroy the trust model in D-005 and D-009; a separate gateway preserves diagnostic integrity while allowing authorized changes.

**Verification requirement:** Approval of this decision does not verify undocumented Flagsmith endpoint behavior. Paths listed as VERIFIED in `docs/implementation/PHASE_0_BASELINE.md` §7 remain path-level facts only; response shapes, permissions, edition limits and write semantics must be confirmed in an isolated sandbox before the gateway relies on them. No undocumented behavior may be assumed.

## D-013 — PostgreSQL with SQL migrations (APPROVED 2026-11-28)

**Decision:** Server persistence uses PostgreSQL with explicit, numbered, reviewable SQL migrations and parameterised queries. JSONB may store versioned report artifacts. No ORM is introduced by this decision.

**Reason:** The target architecture specifies PostgreSQL; explicit migrations keep schema changes transparent and reviewable without adding an abstraction dependency.

## D-014 — Invitation-based identity and secure sessions (APPROVED 2026-11-28)

**Decision:** User registration is invitation-based: an initial workspace owner is created when a workspace is bootstrapped, and further users join by accepting invitations. Passwords are hashed with **Argon2id**. Authentication uses opaque server-side sessions, not client-decodable tokens; session cookies are `Secure` in production and `HttpOnly`, with `SameSite` set appropriately. Cookie-authenticated mutations require CSRF protection. Authorization remains server-side with workspace-scoped roles.

**Reason:** Genuine second-person approval needs real identities and a trustworthy initial owner. Open self-registration, client-held session state, weaker password hashes or CSRF-free cookie mutations would weaken the governance and audit model.

**Scope note:** Decision IDs follow `docs/implementation/TECHNICAL_DECISIONS.md`. D-012 (Fastify backend) is already specified in `docs/ARCHITECTURE.md` and `CLAUDE.md` and was not re-decided here. D-015 and later remain proposed unless explicitly approved.
