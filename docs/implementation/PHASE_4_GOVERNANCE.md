# Phase 4 — B: Segment Override Governance and Approval Workflows

**Goal:** A genuine user can create a segment override change request, a **different** authorised user can approve or reject it through the application or a verified external interaction, and the approved change is executed exactly as approved and audited. This must not merely duplicate Flagsmith's existing feature change-request capability.

**Depends on:** Phase 2 (identity, RBAC, persistence, audit foundation).

## 1. Existing functionality to reuse

- `packages/core/src/flagsmith/client.ts` — `FlagsmithHttpClient` with auth, pagination, retry/backoff, typed errors and redaction. Reuse it; do not build a second HTTP client.
- `packages/core/src/flagsmith/FlagsmithAdapter.ts`, `dto.ts`, `normalize.ts` — pattern for private raw DTOs plus normalized internal types.
- `packages/shared-types/src/index.ts` — `AdapterErrorKind`, strict Zod schemas; add governance contracts here.
- `packages/api/src/auth/*`, `packages/api/src/db/*`, `packages/api/src/domain/audit/*` from Phase 2.
- `packages/web/src/components/app/AppShell.tsx`, `components/app/ui.tsx`, `theme/*` — UI shell and primitives.

## 2. API facts to verify before implementation

VERIFIED from public swagger (path-level only, 2026-11-28):

- Segments: `/api/v1/projects/{project_pk}/segments/`, `/segments/{id}/`, `/segments/{id}/associated-features/`, `/segments/{id}/members/`, `/api/v1/segments/get-by-uuid/{uuid}/`.
- Overrides: `/api/v1/features/feature-segments/`, `/{id}/`, `/get-by-uuid/{uuid}/`, `/update-priorities/`, `/api/v1/environments/{key}/features/{pk}/create-segment-override/`.
- Experimental: `/api/__future__/environments/{key}/features/{id}/segment-overrides/{segment_id}/` DELETE.
- Change requests: `/api/v1/environments/{key}/create-change-request/`, `/list-change-requests/`, `/api/v1/features/workflows/change-requests/{id}/`, `.../approve/`, `.../commit/`.
- Audit: `GET /api/v1/audit/` with `search`, `project`, `environments`, `organisation`, pagination.

UNVERIFIED and blocking:

- Exact request/response schemas and edition/plan requirements for each endpoint.
- Whether the native change-request workflow accepts segment override operations (the swagger does not establish this; user reports say it does not).
- Whether actor information is present in audit records and in what form.
- Rate limits and permission model for experimental endpoints.

**Gate:** verify against an isolated sandbox instance with a read-only token first. If native change requests support the operation, use them; otherwise implement the controlled server-side path in §6. Never invent actor data if upstream does not provide it.

## 3. Proposed modules

```text
packages/core/src/flagsmith/segments.ts       # typed segment/override DTOs + normalizers
packages/core/src/governance/diff.ts          # pure snapshot comparison
packages/api/src/domain/governance/
├── snapshots.ts
├── approvals.ts                              # state machine, transitions, separation rules
├── execution.ts                              # controlled change execution
├── audit.ts
└── notifications/
    ├── slack.ts
    └── discord.ts
packages/api/src/routes/approvals.ts
packages/web/src/services/governanceService.ts
packages/web/src/pages/ApprovalInboxPage.tsx, ApprovalDetailPage.tsx, GovernanceAuditPage.tsx
```

## 4. Segment and override data model (PROPOSED normalized types)

```ts
interface SegmentSnapshot {
  id: number; uuid: string | null; name: string;
  project: number; rules: unknown;                 // verified shape required
  associatedFeatures: readonly number[];
}
interface OverrideSnapshot {
  id: number | null; feature: number; featureName: string;
  segment: number; segmentName: string; environment: number;
  enabled: boolean; value: unknown; valueAvailable: boolean;
  capturedAt: string;
}
```

- Raw DTO schemas stay private to the adapter module, matching `dto.ts` convention.
- Normalize all responses with Zod; unknown fields are ignored safely; pagination reuses the client's `next` handling.
- Persist snapshots with workspace, connection, environment, capture time and source fingerprint.
- Handle 401/403/404 and API schema drift through typed adapter errors; never surface tokens.

## 5. Snapshot comparison and change detection

- Compare previous persisted snapshot with current fetched snapshot and with native audit records where available.
- Produce a `GovernanceChange`: environment, segment identity, associated feature, previous value, proposed/current value, timestamp, actor (only if upstream supplies it), source (`flagdoctor` | `external-audit` | `unknown`).
- External changes detected via audit are recorded as `external` events; they are never silently approved or rewritten.
- Snapshots are immutable once captured.

## 6. Approval domain

### 6.1 State machine

```mermaid
stateDiagram-v2
    [*] --> pending: create request
    pending --> approved: distinct authorized approver
    pending --> rejected: distinct authorized approver
    pending --> expired: deadline reached
    pending --> cancelled: requester cancels
    approved --> executing: execution starts
    executing --> applied: verified result
    executing --> failed: remote error / conflict
    approved --> cancelled: cancelled before execution
    expired --> [*]
    rejected --> [*]
    applied --> [*]
    failed --> [*]
    cancelled --> [*]
```

### 6.2 Required stored fields

Request ID, workspace, requester, target environment, operation type, target segment/feature/override IDs, existing state, proposed state, reason, creation time, expiration time, status, approver, decision, decision timestamp, idempotency key, execution status, execution result, version/optimistic-lock value.

### 6.3 Enforcement

- `requester_id !== approver_id` enforced server-side, including admin/owner users. No self-approval, no frontend-only identity switching.
- Approver must hold `admin` or `owner` in the workspace and be an active user.
- Expired requests cannot be approved; a background check or evaluation-time expiry check is sufficient.
- Duplicate decisions → 409; stale version → 409; conflicting decisions → first valid decision wins and is audited.
- Every transition writes an append-only audit event with actor and timestamp.
- Request creation, approval and execution are separate transactions; execution revalidates permissions and freshness.

## 7. Controlled change execution

```mermaid
sequenceDiagram
    participant U as Approver
    participant API as FlagDoctor API
    participant DB as PostgreSQL
    participant FS as Flagsmith API
    U->>API: approve(requestId, decision)
    API->>DB: verify status/identity/expiry/version
    API->>FS: fetch latest target state
    FS-->>API: current state
    alt state changed unexpectedly
        API->>DB: record conflict/failed
        API-->>U: 409 conflict, no mutation
    else state matches approved snapshot
        alt native change request supported and verified
            API->>FS: create/approve/commit change request
        else controlled server-side path
            API->>FS: execute exact approved operation
        end
        FS-->>API: result
        API->>DB: persist result + audit event
        API-->>U: verified resulting state
    end
```

- Execute only the exact approved operation; no inferred extra fields.
- Never retry non-idempotent writes automatically; use an idempotency key and explicit user retry.
- Handle timeouts, partial failures and permission errors; record them as `failed` with details.
- Direct dashboard changes cannot be prevented by an approval UI. Detect them via upstream audit data where available and document the limitation in UI and docs.

## 8. Audit trail

Record: request creation, approval, rejection, expiration, cancellation, execution start, success/failure, external change detection, notification delivery outcome.

- Append-only at the application layer; ordinary users cannot modify or delete records.
- Include actor identity (or `system`/`unknown` where upstream provides none), before/after values, request ID and correlation ID.
- Audit queries support workspace, actor, target, date range and event type.

## 9. Slack and Discord integrations

### 9.1 Requirements for both

- Server-side credentials; never in browser code or logs.
- Verify incoming callbacks: Slack signing secret/HMAC and timestamp; Discord Ed25519 signature using the application public key.
- Replay protection via timestamp/nonce table; reject stale or reused interactions.
- Map external user ID to a FlagDoctor user before accepting a decision; unmapped users yield a denial message, not an approval.
- Validate that the mapped user is distinct from the requester and has the required role.
- Notifications are requests for action, never approvals by themselves.
- Log delivery outcome and interaction result; failures are visible in the UI.

### 9.2 Flows

```mermaid
flowchart LR
    A[Approval request created] --> B[API sends Slack/Discord message]
    B --> C[Approver clicks Approve/Reject]
    C --> D[Platform sends signed callback]
    D --> E{Verified signature,<br/>fresh nonce, mapped user?}
    E -- No --> F[Reject + log]
    E -- Yes --> G[Run same approval service as web UI]
    G --> H[Audit + notify result]
```

If credentials are unavailable, implement the integration with signed-request tests using fixtures and mark live delivery **UNVERIFIED** in `IMPLEMENTATION_STATUS.md`. Do not claim delivery works.

## 10. Frontend

- Approval inbox: pending requests, filters, expiry countdown, workspace/environment context.
- Request creation: choose segment/feature/override, show existing vs proposed state, reason, TTL.
- Approval detail: full change comparison, requester identity, approver identity, audit history, policy notes.
- Decision controls with confirmation; self-approval attempts are blocked and explained.
- Governance audit page with filters and external-change events.
- Integration configuration page: status, credential presence (never values), test-verification action, delivery log.
- Error states: expired, conflict, 403, remote execution failure, notification failure.

## 11. API and database additions

Routes: `/api/v1/governance/segments`, `/overrides`, `/changes`, `/approvals` (create/list/detail/approve/reject/cancel), `/audit`, `/integrations/slack|discord`.

Tables: `segment_snapshots`, `override_snapshots`, `governance_changes`, `approval_requests`, `approval_decisions`, `notification_deliveries`, `external_change_events`; indexes on workspace/status/expiry and unique constraint on one decision per approver per request.

## 12. Tests (PROPOSED)

- `segments.test.ts` — DTO validation, pagination, 401/403/404, schema drift.
- `diff.test.ts` — added/removed/changed, environment isolation, missing actor.
- `approvals.test.ts` — all state transitions, self-approval blocked, unauthorized approver, expiry, duplicate/conflicting decisions, optimistic lock.
- `execution.test.ts` — native path vs controlled path, state changed → conflict, idempotency, timeout, permission error, partial failure.
- `audit.test.ts` — append-only, completeness, filters.
- `slack.test.ts`, `discord.test.ts` — signature valid/invalid, replay, unknown user, mapped-but-unauthorized user, delivery failure.
- API route tests for auth/RBAC; frontend tests for inbox, detail, decision controls.

## 13. Acceptance criteria

- [ ] Segment/override types and snapshots verified against documented API and persisted.
- [ ] Changes display previous/proposed values, environment, segment, feature, actor only when available.
- [ ] Approval state machine implemented with requester/approver separation and expiry.
- [ ] Approved changes execute exactly once, with conflict detection and audited result.
- [ ] External changes are detected where possible and clearly labelled.
- [ ] Slack and Discord callbacks verified, replay-safe and identity-mapped; live delivery status recorded truthfully.
- [ ] Audit history append-only and queryable.
- [ ] Frontend workflows integrated into the app shell.
- [ ] Tests, typecheck, lint, format check and build pass.
- [ ] `IMPLEMENTATION_STATUS.md` updated.

## 14. Estimated remaining work

Large-to-extra-large: multiple Flagsmith API integrations, identity-sensitive approval state machine, controlled writes, two notification platforms, audit and frontend. Live verification requires sandbox credentials. Full estimate at phase start.
