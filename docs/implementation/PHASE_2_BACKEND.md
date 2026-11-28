# Phase 2 — Complete Backend, Authentication and Persistence

**Goal:** Establish the shared platform required by B, C and D. This is a real production backend, not a temporary mock.

**Depends on:** Phase 0 baseline. Phase 1 must remain functional. **Phase 2 is the critical path for Phases 3–6.**

## 1. Existing functionality to reuse

- `packages/api/src/index.ts` — existing package boundary; currently only `API_PHASE` and `describeApi()`.
- `packages/core/src/engine/runScan.ts`, `scan/*`, `flagsmith/*`, `rules/*`, `report/*` — the API orchestrates core; it must not reimplement diagnosis.
- `packages/shared-types/src/index.ts` — extend rather than duplicate contracts.
- `packages/web/src/App.tsx`, `AppShell.tsx`, `components/app/ui.tsx`, `theme/*` — reuse the shell and primitives for authenticated pages.
- `packages/web/src/services/*` — replace `localStorage` prototype persistence with API clients; keep schema validation at the boundary.
- `.env.example` — add new variable **names** with blank values only (edit permitted when this phase is implemented; not during documentation-only work).

## 2. Target architecture

```mermaid
flowchart TB
    BROWSER[React dashboard] -->|HTTPS + cookie| ROUTES
    CLI[CLI / CI] -->|API token or local core| ROUTES
    ROUTES[Fastify routes<br/>Zod-validated] --> AUTHMW[Auth + RBAC middleware]
    AUTHMW --> SVC[Domain services]
    SVC --> CORE[@flagdoctor/core]
    SVC --> DB[(PostgreSQL)]
    SVC --> CRED[Credential vault<br/>encrypted at rest]
    SVC --> FSAPI[Flagsmith Admin API]
    SVC --> QUEUE[(Redis / BullMQ<br/>only when needed)]
```

Layering: `routes → middleware → services → repositories → database`. Core remains framework-independent. Domain services in `packages/api/src/domain/` own business rules that need persistence (approvals, policies, analytics), while pure deterministic logic goes in `packages/core`.

## 3. Proposed module layout

```text
packages/api/src/
├── index.ts                 # Fastify bootstrap, plugin registration
├── app.ts                   # buildApp() factory for tests
├── config.ts                # env validation (Zod), no secrets in responses
├── errors.ts                # typed HTTP error mapping
├── auth/
│   ├── password.ts          # Argon2id hashing (D-014)
│   ├── sessions.ts          # create/validate/revoke server-side sessions
│   ├── middleware.ts        # requireAuth, requireRole, requireWorkspaceMember
│   └── rbac.ts              # role/permission matrix
├── crypto/
│   └── secrets.ts           # envelope encryption for org tokens
├── db/
│   ├── client.ts            # pg pool, transaction helper
│   ├── migrations/*.sql     # numbered migrations
│   └── repositories/*.ts    # typed data access per domain
├── domain/
│   ├── workspaces/
│   ├── connections/
│   ├── scans/
│   ├── approvals/           # foundation only; used in Phase 4
│   ├── audit/
│   ├── policies/            # tables only; evaluator in Phase 6
│   └── events/              # foundation only; ingestion in Phase 5
├── routes/
│   ├── auth.ts
│   ├── workspaces.ts
│   ├── connections.ts
│   ├── scans.ts
│   └── health.ts
└── tests/
```

## 4. HTTP API (PROPOSED)

All request/response bodies validated with Zod. All errors use a stable typed envelope `{ error: { code, message, details? } }` with no secrets or raw SQL.

| Method | Route | Purpose | Auth |
|---|---|---|---|
| POST | `/api/v1/invitations` | Invite a user to a workspace | owner/admin |
| POST | `/api/v1/invitations/accept` | Create user by accepting an invitation | public + invite token |
| POST | `/api/v1/auth/login` | Session cookie issuance | public |
| POST | `/api/v1/auth/logout` | Revoke session | session |
| GET | `/api/v1/auth/me` | Current identity + roles | session |
| GET/POST | `/api/v1/workspaces` | List/create workspaces | session |
| GET/PUT/DELETE | `/api/v1/workspaces/:id` | Workspace detail/update | member + role |
| GET/POST | `/api/v1/workspaces/:id/members` | Membership management | admin |
| GET/POST/PUT/DELETE | `/api/v1/connections` | Flagsmith connections (token write-only) | admin |
| POST | `/api/v1/connections/:id/validate` | Read-only verify base URL/token | admin |
| GET/POST | `/api/v1/workspaces/:id/environment-mappings` | Explicit env aliases (D-008) | member |
| POST | `/api/v1/workspaces/:id/scans` | Start/record a scan (sync initially) | member |
| GET | `/api/v1/scans/:id` | Full report + artifact + coverage | member |
| GET | `/api/v1/workspaces/:id/scans` | Scan history, filters/pagination | member |
| GET | `/api/v1/health` | Liveness only, no secrets | public |

Phase 4 adds approval routes, Phase 5 event ingestion, Phase 6 policy/write-gateway routes. Do not add them early.

The two-level onboarding, GitHub/GitLab OAuth callbacks, project-level codebase selection and CLI device flow are designed in [`ONBOARDING_AND_INTEGRATIONS.md`](./ONBOARDING_AND_INTEGRATIONS.md). They are not implemented in this document's baseline routes and must not be represented as live until the backend, D-015 storage and OAuth credentials exist.

## 5. Database design (PROPOSED, PostgreSQL)

### 5.1 Core tables

```sql
-- Illustrative DDL for planning; real migrations are created in Phase 2.
users(id uuid pk, email citext unique not null, password_hash text not null,
      display_name text not null, created_at timestamptz not null, disabled_at timestamptz)
sessions(id uuid pk, user_id uuid fk users, token_hash text unique not null,
         created_at timestamptz not null, expires_at timestamptz not null,
         revoked_at timestamptz)
workspaces(id uuid pk, name text not null, created_at timestamptz not null)
workspace_members(workspace_id uuid fk workspaces, user_id uuid fk users,
                  role text not null check (role in ('owner','admin','member','viewer')),
                  primary key (workspace_id, user_id), unique(workspace_id, user_id))
connections(id uuid pk, workspace_id uuid fk workspaces, name text not null,
            base_url text not null, project_ref text not null,
            encrypted_token bytea not null, token_fingerprint text not null,
            created_by uuid fk users, created_at timestamptz not null,
            revoked_at timestamptz, unique(workspace_id, name))
environment_mappings(id uuid pk, workspace_id uuid fk workspaces,
                     alias text not null, flagsmith_environment text not null,
                     unique(workspace_id, alias))
scans(id uuid pk, workspace_id uuid fk workspaces, connection_id uuid fk connections,
      environment_alias text not null, status text not null,
      repository text, commit text, fetched_at timestamptz,
      summary jsonb not null, findings jsonb not null, diagnostics jsonb not null,
      coverage jsonb, snapshot jsonb, references jsonb,
      created_by uuid fk users, created_at timestamptz not null)
audit_events(id bigserial pk, workspace_id uuid fk workspaces, actor_id uuid fk users,
             event_type text not null, target_type text, target_id text,
             metadata jsonb not null, created_at timestamptz not null)
```

The multi-project model (`projects`), per-project Flagsmith connections, OAuth connections/state and device authorizations are specified in `ONBOARDING_AND_INTEGRATIONS.md` and are not part of this illustrative baseline DDL until that design is implemented and D-015 is ratified.

Additional tables are added in later phases: `scan_roots`, `approval_requests`, `approval_decisions`, `segment_snapshots`, `policy_configs`, `policy_decisions`, `instrumentation_keys`, `events`, `analytics_reports`.

### 5.2 Constraints and integrity

- Foreign keys with `ON DELETE RESTRICT` forAudit-relevant identities.
- Unique constraints for workspace-scoped names and approver decisions.
- Indexes: `scans(workspace_id, created_at desc)`, `scans(status)`, `audit_events(workspace_id, created_at desc)`, `events` indexes in Phase 5.
- Transactions: connection creation + audit write; scan artifact + summary; all approval transitions (Phase 4).
- Migrations: numbered, forward-only, applied explicitly; no destructive migration without approval.
- `audit_events` is append-only at the application layer; database role used by the API should lack `UPDATE`/`DELETE` on that table where feasible.

### 5.3 Full snapshot artifact

`scans.snapshot` stores the normalized `FlagSnapshot`; `scans.references` stores the canonical `FlagReference[]`. This extends Phase 1's report boundary while preserving `schemaVersion: 1` compatibility for existing JSON consumers. Report JSON remains valid if optional artifact sections are absent.

## 6. Authentication and authorization

### 6.1 Identity

- Invitation-based registration only (APPROVED D-014): no open self-registration. A workspace bootstrap creates the initial workspace owner; all later users join by accepting a scoped invitation.
- Password hashing: Argon2id (APPROVED D-014). No scrypt fallback under this decision; never plain SHA or ad-hoc hashing.
- Uniform error responses for unknown user vs wrong password; constant-time comparison.
- Email verification not required for the first release unless the identity decision chooses it.

### 6.2 Sessions

- Opaque server-side session token stored hashed (`sessions.token_hash`); cookie `HttpOnly`, `Secure` in production, `SameSite=Lax` (or `Strict` if UX permits). No client-decodable session state (APPROVED D-014).
- Absolute expiry plus idle expiry; revocation on logout and on password change.
- CSRF protection on every cookie-authenticated mutation (double-submit token or `Origin` checks), required by D-014. Reuse the same mechanism for approval and write routes later.

### 6.3 RBAC

| Role | Permissions |
|---|---|
| owner | all workspace operations, member management, connection management |
| admin | workspace config, connections, scans, approvals (not self-approval) |
| member | create scans, view reports, create approval requests |
| viewer | read-only views |

Authorization is checked server-side on every route. The browser never decides access. Requester/approver separation is enforced in Phase 4 and Phase 6 using `actor_id` compared against `requester_id`.

## 7. Flagsmith credential security

- Organisation token is accepted only by `POST/PUT /connections`, written to `connections.encrypted_token` via envelope encryption: a per-record data key encrypted by a master key from `CREDENTIAL_ENCRYPTION_KEY` or KMS.
- `token_fingerprint` (non-reversible) supports "already configured" checks without exposing the token.
- GET routes return metadata only, never the token. Token rotation is a dedicated write operation that revokes the old value.
- All adapter errors pass through existing redaction (`packages/core/src/flagsmith/errors.ts`); add database/log redaction for any new code paths.
- Least privilege: use a read-only org token where possible. D-011 is approved, but Phase 6 must still use a separately scoped write credential and explicit authorization; never call the gateway from scan or report code.

## 8. Shared contracts and frontend integration

- Extend `packages/shared-types` with API request/response schemas; generate TypeScript types via `z.infer`.
- Add typed API client module in `packages/web/src/services/apiClient.ts` (PROPOSED): credentials `include`, standardized error parsing, retry only for idempotent GETs.
- Replace `localStorage` as the source of truth for anything now server-backed: scans, workspace config, environment mappings, connections metadata.
- Keep `localStorage` only for non-sensitive UI preferences (theme, sidebar) — see `theme/storage.ts` and `services/sidebarPreference.ts`.
- UI states required: loading, empty, validation error, network failure, 401 → login redirect, 403 → authorization message, 409 conflict, 5xx retry suggestion.
- Auth pages (`pages/AuthPages.tsx`) become real flows; remove the "authentication not configured" notice when the backend is live.

## 9. Error handling

| Failure | Response |
|---|---|
| Invalid payload | 400 with Zod issue summary (no raw values) |
| Unauthenticated | 401 |
| Insufficient role / cross-workspace access | 403 (do not reveal existence) |
| Missing resource | 404 |
| Duplicate name / stale update | 409 |
| Flagsmith auth failure | 502 with adapter error kind from core; token redacted |
| Database failure | 500 generic, correlation ID logged without secrets |
| Rate limit | 429 with `Retry-After` on ingestion later |

## 10. Tests (PROPOSED)

- `packages/api/src/app.test.ts` — app boots, health, typed error envelope.
- `packages/api/src/auth/*.test.ts` — registration/invite, login, logout, expiry, revocation, password hashing, CSRF.
- `packages/api/src/routes/*.test.ts` — every route: happy path, invalid payload, 401, 403, 404, 409.
- `packages/api/src/db/repositories.test.ts` — constraints, transactions, isolation.
- `packages/api/src/crypto/secrets.test.ts` — encrypt/decrypt round trip, wrong key fails, no plaintext token in row.
- `packages/api/src/domain/scans.test.ts` — orchestrates core, persists artifact, preserves Phase 1 findings.
- `packages/web/src/services/apiClient.test.ts` — error mapping and auth failures.
- Integration tests use a disposable PostgreSQL database and injected fake Flagsmith `fetchImpl`; no real tokens.

## 11. Security review checklist

- [ ] No secrets in responses, logs, error messages or client bundles.
- [ ] Password hashes never logged; token fingerprints non-reversible.
- [ ] All Zod validation at boundaries; no raw SQL string interpolation.
- [ ] CSRF protection on all cookie-authenticated mutations.
- [ ] Workspace isolation verified with a second user/second workspace.
- [ ] Session expiry/revocation tested.
- [ ] Audit writes happen for identity and connection changes.
- [ ] Existing scanner/adapter behavior unchanged (regression suite green).

## 12. Acceptance criteria

- [ ] Fastify app with typed, validated routes and centralized error handling.
- [ ] PostgreSQL migrations applied; core domain tables present.
- [ ] Initial workspace owner is created at bootstrap; invited users can accept invitations, log in, receive scoped sessions and log out.
- [ ] RBAC enforced server-side; cross-workspace access denied.
- [ ] Flagsmith connection token encrypted at rest, write-only, redacted; validation route works.
- [ ] Scans and full artifacts persisted and retrievable; Phase 1 JSON still importable.
- [ ] Frontend uses backend data; only UI preferences remain in `localStorage`.
- [ ] Loading/empty/error/auth states implemented.
- [ ] New and existing tests pass; typecheck, lint, format check and build pass.
- [ ] `IMPLEMENTATION_STATUS.md` updated with commit hash and real results.

## 13. Estimated remaining work

Large. This phase introduces a server, database, migrations, identity, RBAC, encryption and frontend rewiring. Full estimate must be produced at phase start; if infeasible, stop and ask the user before beginning.

## 14. Environment variables

`DATABASE_URL`, `SESSION_SECRET`, `CREDENTIAL_ENCRYPTION_KEY` (or KMS equivalent), existing `FLAGSMITH_TOKEN` / `FLAGSMITH_BASE_URL` semantics move server-side. Add names to `.env.example` with blank values during implementation.
