# Onboarding, OAuth Connections and Multi-Project Design

> **Design direction with initial implementation.** This document records the user-selected direction of 2026-11-28 and the initial code added the same day. It does not ratify a new canonical decision or make an UNVERIFIED API behavior verified. Live OAuth, PostgreSQL and provider repository access still require credentials and a database; tests use an in-memory store and mocked HTTP.

## 1. User-selected direction

| Area | Direction |
|---|---|
| Flagsmith connection | **Token now, OIDC later.** Flagsmith's documented Management API authentication is an Organisation API token or a short-lived bearer token from an OIDC trust relationship. There is no documented user OAuth "connect account" flow, so no such flow is promised. |
| GitHub / GitLab codebase connections | OAuth first, using registered OAuth applications, server-side token exchange and encrypted server-side storage. Personal tokens remain a fallback only where a provider OAuth flow is unavailable. |
| CLI | Device/browser flow: CLI requests a code, opens or prints a verification URL, and receives a scoped CLI credential after browser authorization. No Organisation token or provider PAT is stored in the CLI workspace. |
| Scope | Two onboarding levels: **user-level** and **project-level**. A user/workspace may own multiple projects, each with its own Flagsmith connection, environment mapping and codebase integrations. |

This direction is recorded as **D-021 (user-selected design direction)** in `TECHNICAL_DECISIONS.md`. D-015 (envelope encryption) is still unapproved and must be ratified before provider tokens are stored server-side.

## 2. Verified facts and constraints

- Flagsmith Management API authentication: Organisation API token (`Authorization: Api-Key …`) or bearer token from `POST /api/v1/auth/oidc/token/` using an OIDC trust relationship. Granular permissions and OIDC trust relationships require an eligible Flagsmith plan. The user must not be shown an OAuth button that implies an undocumented capability.
- GitHub and GitLab OAuth are provider flows that require registered applications, client IDs/secrets and configured redirect URIs. The user has indicated credentials will be provided; exact scopes and redirect URIs must be verified before implementation.
- D-006: Organisation tokens and provider secrets are never sent to browser code.
- D-014: invitation-based registration with an initial workspace owner, Argon2id, opaque server-side sessions, `HttpOnly`/`Secure` cookies and CSRF protection are approved.
- D-008: Flagsmith environments are explicitly mapped; do not infer them from branch names.
- D-011: scans remain read-only. Connection setup and repository listing are separate from diagnostic execution.
- No prototype or fake UI is acceptable. Until the backend, D-015 storage and real OAuth credentials exist, the UI must state that the connection is not configured rather than pretend it works.

## 3. Level 1 — User-level onboarding

Trigger: the user accepts an invitation or bootstraps the first workspace.

Flow:

1. Accept invitation (or create the first workspace as the initial owner) using the approved invitation model.
2. Set or confirm profile and password (Argon2id); receive an opaque session cookie.
3. Land on a user-level onboarding page that explains the next step is project setup. No Flagsmith token or repository credential is requested here.
4. The user creates or selects a workspace. Workspace membership and role are enforced server-side.

The user-level flow establishes identity only. It does not connect any external system.

## 4. Level 2 — Project-level onboarding

A project belongs to a workspace. A user or workspace can have multiple projects; each project has independent connections and mappings.

### 4.1 Step A — Connect Flagsmith

1. Ask for the Flagsmith base URL. Default to the hosted global Management API URL when the user chooses the hosted instance; allow a self-hosted URL explicitly.
2. For hosted and self-hosted instances at this stage, ask for the Organisation API token as a **secret**. Submit it to the backend only. The backend validates it with read-only Management API GET requests and stores it server-side only after D-015 is approved.
3. Ask the user to select a project and map environment aliases explicitly (D-008). Store the mapping per project.
4. Explain clearly: "OIDC trust-relationship sign-in is planned for later; it requires an eligible Flagsmith plan and an identity provider." Do not present it as available now.
5. A failed or partial snapshot never produces diagnostic findings; the connection is marked UNVERIFIED until a successful read-only validation.

### 4.2 Step B — Add codebase integrations

The user multi-selects **GitHub**, **GitLab** and/or **Local**.

- **GitHub / GitLab:** start the server-side OAuth flow for each selected provider. After callback, list repositories from the provider API and let the user select which repositories belong to this project. Store the encrypted provider credential scoped to the project and workspace; the browser receives only connection metadata and status.
- **Local:** accept a local path or use the CLI device flow to attach a local checkout. The browser never receives filesystem tokens; the CLI or backend validates the path within the allowed workspace boundary.
- Selecting multiple providers is additive. Each provider connection is recorded separately and can be revoked independently.
- Repository listing and connection setup do **not** execute repository code. Remote source-provider scanning remains a later phase concern; this onboarding only records the integration and selected repositories.

## 5. GitHub / GitLab OAuth sequence (PROPOSED)

1. Browser calls `POST /api/v1/workspaces/:workspaceId/projects/:projectId/oauth/:provider/start`.
2. Backend verifies session and CSRF, creates a single-use `state` (and `nonce` where applicable) bound to the session and project, stores it server-side with a short expiry, then redirects to the provider authorization endpoint with minimal scopes.
3. Provider redirects to the registered callback. Backend validates `state`/nonce, rejects mismatches, and exchanges the authorization code server-side using the client secret (PKCE where supported).
4. Backend maps the provider identity to the FlagDoctor user, stores the encrypted token with a non-reversible fingerprint, writes an audit event, and returns only connection metadata to the browser.
5. Backend fetches the repository list with least-privilege credentials. No provider access token is echoed to the browser or logged.
6. The user selects repositories; the selection is stored per project.

Exact scopes, callback URLs, token lifetime and refresh behavior must be verified against the providers and the credentials the user supplies. No assumptions are made about undocumented response fields.

## 6. CLI device/browser flow (PROPOSED)

1. `flagdoctor login` or an interactive `init` calls the backend device-authorization endpoint and receives a short code plus a verification URL.
2. The CLI prints the code and URL, then polls the device-token endpoint at a bounded interval.
3. In the browser, the user signs in with the approved session flow and explicitly authorizes the device, selecting the workspace/project scope. CSRF and session checks apply.
4. On success the CLI receives an **opaque CLI credential**, not an Organisation API token or provider PAT. It is stored outside the repository (OS credential store where available; otherwise a user-level file with restrictive permissions) and can be revoked server-side.
5. `init` then uses backend endpoints to list connected projects and codebase integrations. Local repositories stay local; remote repositories are handled by a future bounded source provider, never by running repository code.
6. Device code expiry, polling limits, revocation and audit events are required.

## 7. Proposed data model additions

These extend the Phase 2 model in `PHASE_2_BACKEND.md`; they are not migrations and must not be created until the design is approved and D-015 is ratified.

```text
projects(id, workspace_id, name, created_by, created_at, archived_at)
project_flagsmith_connections(id, project_id, base_url, project_ref, encrypted_token,
                              token_fingerprint, status, created_by, created_at, revoked_at)
project_codebases(id, project_id, provider, external_repo_id, display_name,
                  selected_at, selected_by, status)
oauth_connections(id, project_id, provider, provider_account_id, encrypted_token,
                  token_fingerprint, scopes, created_at, revoked_at,
                  unique(project_id, provider, provider_account_id))
oauth_states(id, project_id, user_id, provider, nonce_hash, state_hash,
             redirect_uri, expires_at, consumed_at)
device_authorizations(id, user_id, workspace_id, project_id, code_hash,
                      expires_at, authorized_at, revoked_at)
```

Constraints: workspace/project scoping on every row, foreign keys with `ON DELETE RESTRICT` for audit-relevant identities, append-only audit events, unique constraints for provider accounts per project, and no plaintext secrets in any column.

## 8. Proposed web and API surfaces

Web routes:

- `/onboarding/user` — identity and workspace bootstrap.
- `/onboarding/project` — Flagsmith connection, then codebase multi-select and repository selection.
- `/projects/:projectId/settings/integrations` — manage connections for an existing project.
- Project switcher in the app shell once multiple projects exist.

API routes (all CSRF-protected for cookie mutations):

- Workspace/project CRUD under `/api/v1/workspaces/:id/projects`.
- Flagsmith connection create/validate/revoke per project.
- OAuth start/callback/status/revoke for GitHub and GitLab.
- Repository listing and codebase selection per project.
- Device authorize/token/revoke endpoints for CLI.

Existing pages must not be wired to fake data. The backend remains the source of truth for connection status and project membership.

## 9. Verification requirements before implementation

1. Provide GitHub and GitLab OAuth client IDs, secrets, callback URLs and required scopes; confirm whether self-hosted GitLab instances must be supported at this stage.
2. Ratify D-015 before storing provider tokens or Organisation tokens server-side.
3. Confirm the Flagsmith plan and IdP details if OIDC trust relationships are to be implemented later; until then, keep token-based connection as the only truthful option.
4. Verify provider repository-list and user-identity response fields against live sandbox accounts; mark any untested capability UNVERIFIED.
5. Verify the device flow’s security properties (code entropy, expiry, polling rate, revocation) before exposing it.
6. Confirm the multi-project UX: whether projects are always inside a workspace and whether a user may belong to multiple workspaces.

## 10. Phase impact

This design belongs to Phase 2 (platform) and does not change the approved phase order: `0 → (1,2) → (3,4,5) → 6 → 7`. Phase 2 must establish identity, sessions, CSRF, projects, encrypted connections and OAuth callbacks before any project-level onboarding page can be considered complete. Remote repository scanning is not part of this onboarding design; it remains a later source-provider capability. No capability A–D is skipped or reduced by this document.

## 11. Initial implementation status (2026-11-28)

Implemented code (not committed):

- `packages/api` — Fastify app with invitations, Argon2id login, opaque sessions, CSRF, workspaces, multiple projects, Flagsmith token discovery/connection, GitHub/GitLab OAuth start/callback/revoke, repository listing, codebase selection, audit records and CLI device authorization.
- `packages/api/migrations/001_onboarding.sql` and `npm run api:migrate` — PostgreSQL schema and migration runner.
- `packages/web` — real login and invitation acceptance, two onboarding pages, provider multi-select, OAuth redirects, repository selection, local paths and a device authorization page.
- `packages/cli` — `login` device flow and `whoami`, storing only an opaque CLI credential outside the repository.

Verification performed: `npm run build`, `npm run lint`, `npm test` (201 tests), `npm run web:build`. API tests use `MemoryStore` and injected mocked `fetchImpl`; no live provider calls were made.

Still required before calling the flow production-complete: real OAuth client credentials and redirect URIs, D-015 ratification for production secret storage, a PostgreSQL instance with the migration applied, live sandbox verification of provider and Flagsmith responses, and a security review of the device flow. Until then, the flow is code-complete but UNVERIFIED against live services.

### 11.1 Basic signup, login and onboarding (user request, 2026-11-28)

- `POST /api/v1/auth/signup` creates an account, an initial workspace with an owner membership and an opaque session in one transaction; Argon2id hashing and the existing cookie/CSRF design are unchanged. Invitation acceptance still works for joining additional workspaces.
- The signup page calls this endpoint when no invitation token is present, and both signup and login route to `/onboarding/user`; the user-level onboarding page then links to project setup. This adds direct self-registration to the ratified D-014 invitation-only identity model and should be explicitly ratified as a decision update.
- `001_onboarding.sql` is applied to the configured PostgreSQL/Neon database: `schema_migrations` contains the migration and all 15 domain tables exist. A temporary test account exercised signup → `/auth/me` → login → logout against that database and was removed afterwards; no live Flagsmith or OAuth call was made.
- Database primary keys are genuine UUIDs. The previous base64url row IDs were rejected by the `uuid` columns, so `newId()` now generates all row IDs; opaque tokens still use `randomToken()`.
