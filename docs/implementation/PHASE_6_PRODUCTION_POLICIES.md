# Phase 6 — C: Production Safety Policies and Guardrails

**Goal:** A risky operation cannot pass through FlagDoctor's own execution pathway unless every required policy decision, identity, typed confirmation and approval has been fulfilled. This is a real write gateway, not a coloured banner or a frontend confirmation dialog.

**Depends on:** Phase 4 (identity-based approvals, audit, notifications) and Phase 5 (exposure information for thresholds).

## 1. Decision change — APPROVED 2026-11-28 (D-011)

Current `docs/DECISIONS.md` **D-005** says:

> "Initial Flagsmith integration reads configuration through the Admin API. Scanning does not toggle or modify flags."

`docs/PRODUCT_SPEC.md` also lists "Writing/toggling remote flags during scans" as a non-goal.

Phase 6 requires a controlled write pathway. Proposed resolution (new decision, not a silent weakening):

- **D-011 (APPROVED 2026-11-28, recorded in `docs/DECISIONS.md`):** "Scans remain read-only. A separately authenticated, narrowly scoped change gateway may execute explicitly approved Flagsmith operations. It is never invoked by scanning, requires policy evaluation and typed confirmation, and records every attempt in the audit log."
- Keep D-005 for scanning; add D-011 for the gateway.
- D-011 is already reflected in `docs/DECISIONS.md`, `docs/implementation/TECHNICAL_DECISIONS.md`, `MASTER_PLAN.md`, `PHASE_0_BASELINE.md` and `IMPLEMENTATION_STATUS.md`. Phase 7 must still align root-level canonical docs (`PRODUCT_SPEC.md`, `README.md`, `ARCHITECTURE.md`) without weakening this decision.
- Implementation still requires Phases 4 and 5 to be COMPLETE and sandbox verification of the write endpoints. There is no acceptable 'dry-run only' substitute that may be called complete.

## 2. Existing functionality to reuse

- `packages/core/src/flagsmith/client.ts` — HTTP client with redaction and typed errors; extend for carefully scoped write calls.
- `packages/core/src/flagsmith/FlagsmithAdapter.ts` — fetch latest state before any change (read-before-write).
- `packages/shared-types/src/index.ts` — config schema, explicit `environments` alias mapping (D-008), `AdapterErrorKind`; add policy contracts.
- Phase 2 auth/RBAC/sessions/CSRF; Phase 4 approval state machine and audit; Phase 5 exposure metrics.
- `packages/web/src/components/app/AppShell.tsx` — environment banners and operation context.

## 3. API facts (VERIFIED paths, UNVERIFIED behavior)

From public swagger (2026-11-28):

- Feature writes: `/api/__future__/environments/{key}/features/{id}/` (PUT/PATCH, experimental), `/api/v1/features/featurestates/{id}/`, `/api/v1/environments/{key}/featurestates/{id}/`.
- Change requests: `/api/v1/environments/{key}/create-change-request/`, `/list-change-requests/`, `/api/v1/features/workflows/change-requests/{id}/`, `.../approve/`, `.../commit/`.
- Audit: `GET /api/v1/audit/` for external change detection.

Request bodies, required permissions, plan limits and response shapes must be verified in a sandbox. Never test writes against production.

## 4. Proposed modules

```text
packages/core/src/policies/
├── schema.ts          # policy contracts (Zod)
├── evaluate.ts        # pure deterministic evaluator
└── risk.ts            # risk classification
packages/api/src/domain/policies/
├── service.ts         # load policies, evaluate, persist decisions
├── confirmation.ts    # typed confirmation tokens
└── gateway.ts         # controlled Flagsmith write execution
packages/api/src/routes/policies.ts, changes.ts
packages/web/src/services/policyService.ts
packages/web/src/pages/ChangeRequestPage.tsx, PolicySettingsPage.tsx
packages/web/src/components/EnvironmentBanner.tsx
```

## 5. Environment identification

- Prominent, explicit environment indicator in the app shell: workspace, project, environment alias, Flagsmith environment name, and whether the operation is production.
- Use text plus colour plus icon; never colour alone. Confirm the target before each change.
- Environment identity comes from explicit `flagsmith.environments` mapping (already supported in `flagdoctorConfigSchema`); never infer from branch names (D-008).
- Each change request states the exact target environment and project.

## 6. Policy schema (PROPOSED)

```ts
interface Policy {
  id: string;
  workspaceId: string;
  name: string;
  enabled: boolean;
  conditions: {
    environments?: string[];              // aliases
    operations?: string[];                // toggle_on, toggle_off, rollout_increase, override_change
    flags?: string[];
    rolloutChangeAbove?: number;          // percentage points
    exposureThreshold?: number;           // minimum events/sample required
    highRiskFlags?: string[];
    timeWindows?: { timezone: string; weekdays: number[]; start: string; end: string }[];
    blackoutPeriods?: { from: string; to: string; timezone: string; reason: string }[];
  };
  requirements: {
    typedConfirmationPhrase?: string;
    requireApproval?: boolean;
    requiredRole?: 'admin' | 'owner';
    minApprovals?: number;
  };
}
```

Missing or unreliable exposure/metric data must be treated as **insufficient information**, never as zero risk. Evaluation returns warnings and, when configured, `DENY` or `REQUIRE_APPROVAL`.

## 7. Evaluation engine

Deterministic, server-side, pure function in core:

```ts
type PolicyDecision =
  | { outcome: 'ALLOW'; policyId: string | null; explanation: string; risk: RiskLevel; evidence: unknown }
  | { outcome: 'DENY'; policyId: string; explanation: string; risk: RiskLevel; requiredActions: string[] }
  | { outcome: 'REQUIRE_CONFIRMATION'; policyId: string; typedPhrase: string; explanation: string; risk: RiskLevel }
  | { outcome: 'REQUIRE_APPROVAL'; policyId: string; explanation: string; risk: RiskLevel; requiredActions: string[] };
```

Rules:

- Evaluate **all** applicable policies; combine as most restrictive wins.
- Include policy ID, explanation, risk classification, required actions and evidence inputs in the result.
- Re-evaluate on the server at execution time, not only when the form is displayed.
- Store decision artifacts with request ID, inputs snapshot and timestamp.
- Risk levels: `low | medium | high | critical`; classification uses environment, rollout delta, exposure data quality, high-risk flag list and time window.

## 8. Typed confirmation and approval

- When `REQUIRE_CONFIRMATION`, generate a short-lived confirmation token bound to: user, workspace, operation, target state, policy decision and expiration.
- The user must type an exact phrase derived from the operation (environment + flag + action); mismatches fail without consuming the token.
- When `REQUIRE_APPROVAL`, create an approval request through the Phase 4 service; requester cannot approve; role and expiry enforced there.
- Confirmation is not approval and approval is not confirmation; both are required when policies demand both.

## 9. Controlled write gateway

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Dashboard
    participant API as Policy API
    participant EV as Policy evaluator
    participant AP as Approval service
    participant GW as Write gateway
    participant FS as Flagsmith API
    participant DB as Audit log
    U->>UI: request change (flag, env, target state)
    UI->>API: POST /changes (with CSRF)
    API->>FS: fetch latest state (read-before-write)
    API->>EV: evaluate policies + risk
    EV-->>API: ALLOW/DENY/REQUIRE_*
    API->>DB: record attempted operation + decision
    alt DENY
        API-->>UI: denied with explanation
    else REQUIRE_CONFIRMATION / APPROVAL
        API->>AP: obtain typed confirmation / distinct approver
        AP-->>API: verified
    end
    API->>GW: execute approved operation with idempotency key
    GW->>FS: re-fetch state and verify freshness
    FS-->>GW: current state
    alt state changed or stale approval
        GW->>DB: record conflict/failed
        GW-->>API: 409 conflict
    else fresh
        GW->>FS: execute exact permitted change
        FS-->>GW: result
        GW->>FS: verify resulting state
        GW->>DB: audit success/failure
        GW-->>API: verified result
    end
    API-->>UI: final result + audit entry
```

Gateway safety rules:

1. Authenticate and authorise the user; re-check role at execution.
2. Identify workspace/project/environment explicitly.
3. Fetch latest state; classify operation; evaluate all policies.
4. Enforce typed confirmation and approval.
5. Verify request freshness (version/hash/expiry).
6. Execute only the permitted change; never infer extra fields.
7. Record success/failure and return verified resulting state.
8. Idempotency key on every mutation; no automatic retry of non-idempotent writes.
9. Handle concurrency (optimistic lock → 409), timeouts, partial failures, stale approvals, permission errors and rate limits.
10. Organisation credentials stay server-side and encrypted (D-006); use a scoped credential where possible.

## 10. Audit and notifications

- Every attempted, denied, approved, executed and failed operation is appended to the audit log with actor, policy decision, evidence and result.
- Alerts for risky production operations and policy violations via the Phase 4 notification layer; signed callbacks only.
- Notification delivery failure does not weaken enforcement; it is recorded and displayed.

## 11. Enforcement boundary (must be documented in UI and docs)

FlagDoctor enforces policies for writes that pass through **its own gateway**. It cannot intercept arbitrary Flagsmith dashboard changes or changes made through unrelated SDKs/clients. Where possible, credentials and permissions should be configured so FlagDoctor is the authorised execution path. Detect external modifications using available audit records and label them as external. Do not claim universal enforcement.

## 12. Frontend

- Environment banners using explicit text/icons, not colour alone.
- Exact operation summary: workspace, project, environment, flag, old state, proposed state.
- Risk indicators, policy explanations, typed confirmation input, approval status, final result and audit entry link.
- Clear denial and conflict states; no silent retries.

## 13. Tests (PROPOSED, mocks or isolated sandbox only)

- `policies/schema.test.ts` — valid/invalid policy definitions, timezone validation.
- `policies/evaluate.test.ts` — each condition type, most-restrictive combination, missing exposure data, blackout boundaries, DST/timezone cases.
- `confirmation.test.ts` — correct/incorrect phrase, expiry, replay, binding to operation.
- `gateway.test.ts` — ALLOW/DENY/REQUIRE paths, approval enforcement, concurrent modification, stale approval, idempotency, timeout, partial failure, permission error, resulting-state verification.
- `audit.test.ts` — every attempt logged; external change detection.
- API route tests — CSRF, 401/403/409, typed errors.
- Frontend tests — banners, confirmation, policy explanation, final result.

## 14. Acceptance criteria

- [x] D-011 approved and canonical decision docs updated before implementation (2026-11-28).
- [ ] Environment identity explicit and visible; no colour-only safety signal.
- [ ] Policy schema and deterministic evaluator cover all listed condition/requirement types.
- [ ] Evaluation returns ALLOW/DENY/REQUIRE_CONFIRMATION/REQUIRE_APPROVAL with explanation and evidence.
- [ ] Missing metrics never treated as zero risk.
- [ ] Typed confirmation and distinct-user approval enforced server-side.
- [ ] Gateway re-evaluates policies, re-fetches state, verifies freshness and returns verified state.
- [ ] All attempts audited; risky-operation alerts implemented.
- [ ] Enforcement boundary documented in UI and documentation.
- [ ] All write tests use mocks or an isolated sandbox; no production mutations.
- [ ] Tests, typecheck, lint, format check and build pass; `IMPLEMENTATION_STATUS.md` updated.

## 15. Estimated remaining work

Large: policy language, evaluator, confirmation/approval integration, safe write gateway, audit/notification wiring and extensive adversarial tests. D-011 is approved; work remains blocked until Phases 4 and 5 are COMPLETE and the write endpoints are verified in an isolated Flagsmith sandbox.
