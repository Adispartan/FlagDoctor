# Phase 5 — D: Feature Flag Exposure and Outcome Analytics

**Goal:** A developer can instrument or import real application events, identify corresponding flag exposures, select an outcome metric, and obtain reproducible statistical comparisons with transparent assumptions and limitations. This must not become a decorative chart dashboard.

**Depends on:** Phase 2 (auth, persistence, encryption, API). Feeds Phase 6 risk thresholds.

## 1. Existing functionality to reuse

- `packages/shared-types/src/index.ts` — Zod validation pattern; add event/analysis schemas there.
- `packages/core/src/flagsmith/*` — environment mapping and normalized environment identity; use to match events to configured environments.
- `packages/web/src/services/radarService.ts` — repository→file→flag→environment relationship model; reuse for context, not as evidence of exposure.
- `packages/web/src/components/app/AppShell.tsx`, `components/app/ui.tsx` — UI shell/primitives.
- `packages/api/src/auth/*`, `packages/api/src/db/*` from Phase 2 — ingestion auth and persistence.

Important invariant: D-009 says static references are not runtime traffic. Analytics data comes from **observed events**, never from scanner findings.

## 2. Event architecture

```mermaid
flowchart LR
    APP[Application SDK / instrumentation] -->|HTTPS + scoped key| ING[Authenticated ingestion API]
    CSV[CSV / JSON import] --> ING
    ING --> VAL[Zod validation<br/>+ idempotency + rate limit]
    VAL --> DB[(Events table<br/>partitioned by time)]
    DB --> CORR[Correlation engine]
    FS[Flagsmith exposure data<br/>where verified] --> CORR
    CORR --> STAT[Statistical analysis]
    STAT --> REPORT[(Analytics reports)]
    REPORT --> UI[Dashboard]
```

## 3. Event contract (PROPOSED)

```ts
interface AnalyticsEvent {
  eventId: string;                 // client-generated UUID; idempotency key
  type: 'exposure' | 'variant_assignment' | 'conversion' | 'error' | 'latency' | 'custom';
  flagName: string | null;         // null allowed for custom events
  environment: string;             // explicit alias, never inferred from branch
  subjectId: string;               // pseudonymous; no email/raw PII
  occurredAt: string;              // ISO-8601 with timezone
  receivedAt: string;             // server time
  variant: string | null;
  metricName: string | null;
  numericValue: number | null;
  categoryValue: string | null;
  source: { sdk?: string; version?: string; importBatch?: string };
}
```

- Validate with Zod at ingestion; reject unknown types, future timestamps beyond a configurable skew, missing subject, env not mapped in workspace.
- Pseudonymous subject IDs; document data-minimization rules; provide deletion by subject and workspace.
- Assignment events must reflect **actual evaluated variants** from the application SDK/Flagsmith evaluation context, not configured flag state. Instrumentation must be documented accordingly.

## 4. Ingestion

- Routes: `POST /api/v1/events` (single), `POST /api/v1/events:batch` (bounded batch), `POST /api/v1/events/import` (CSV/JSON import with validation report).
- Authentication: scoped ingestion key per workspace/environment, not the organisation token. Keys are hashed at rest, rotatable and revocable.
- Idempotency: unique `(workspace_id, event_id)`; duplicates return `200/201` without double counting.
- Payload limits: max body bytes and max batch size; 413 on exceed.
- Rate limiting per ingestion key with `429` + `Retry-After`.
- Timestamp validation: reject events older than retention window or too far in the future; record `receivedAt` separately for late-event handling.
- Error reporting: per-item errors for batches/imports (index + reason), not just a global failure.
- No organisation token is ever accepted by ingestion endpoints.

## 5. Application instrumentation (PROPOSED interface)

Provide a small, documented client helper (separate package or module, decided in `TECHNICAL_DECISIONS.md`):

```ts
analytics.exposure({ flagName, environment, subjectId, variant });
analytics.conversion({ flagName, environment, subjectId, metricName, value });
analytics.error({ flagName, environment, subjectId, metricName });
analytics.latency({ flagName, environment, subjectId, metricName, valueMs });
```

Requirements:

- Non-blocking, buffered batching with retry; never crash the host application.
- Explicit opt-in and clear documentation of what data leaves the application.
- Examples showing how to obtain the evaluated variant from Flagsmith SDK results.
- If live Flagsmith exposure data can be read (UNVERIFIED — see swagger `/api/v1/analytics/flags/`, `/experiments/{id}/exposures/`), document how it maps to the event model; otherwise rely on application-side events.

## 6. Storage and lifecycle

- `events` table with columns matching the contract; indexes on `(workspace_id, environment, occurred_at desc)`, `(flag_name, occurred_at desc)`, `(subject_id, occurred_at desc)`, `(type, metric_name)`.
- Partition by time (monthly) when volume warrants; retain raw events for a configured period and roll up aggregates (`event_aggregates`) for older windows.
- Deduplication via unique event ID; retention job deletes or anonymises old events; subject deletion endpoint.
- Privacy: no raw PII; configurable retention; access to events limited to workspace members with appropriate role.
- Aggregation is derived data; never overwrite raw events with aggregates.

## 7. Correlation engine

- Inputs: flag, environment, date window, treatment/control definitions, outcome metric, subject cohort filters.
- Exposure join: subjects with an `exposure`/`variant_assignment` event for the flag in the window; outcomes are subsequent events for the same subject.
- Cohort safety: never mix environments, flag variants, incompatible metric definitions or different time windows; report excluded subjects.
- Support: conversion rate, error rate, latency mean where appropriate, sample counts, absolute/relative effect, time-series comparison.
- Repeated exposures deduplicated per subject per flag per window (document the rule).
- Delayed conversions: configurable attribution window; events outside it are excluded and counted.

```mermaid
flowchart TD
    A[Events in window] --> B[Filter environment + flag]
    B --> C[Assign subjects to variants<br/>from exposure events]
    C --> D[Attach outcomes within attribution window]
    D --> E{Cohort valid?<br/>no SRM, no mixed env}
    E -- No --> F[Report warning; do not compute significance]
    E -- Yes --> G[Aggregate per variant]
    G --> H[Statistical analysis]
```

## 8. Statistical analysis

Methods (deterministic implementations, no opaque library magic):

| Metric | Method | Notes |
|---|---|---|
| Binary (conversion/error) | Two-proportion z-test, absolute/relative effect, confidence interval | Report counts and proportions |
| Continuous (latency) | Welch's t-test, mean difference CI | Check normality/skew; warn when inappropriate |
| All | Sample-size / minimum detectable effect check | Do not claim significance below requirements |

Required handling:

- Small samples: report `insufficient_data`, no significance claim.
- Sample-ratio mismatch: warn and suppress significance.
- Missing data: count and report; never impute silently.
- Multiple comparisons: document correction strategy (e.g. Bonferroni/Benjamini–Hochberg) when many metrics are tested.
- Repeated peeking: show sequential-testing caveat; do not treat repeated looks as independent.
- Delayed conversion: attribution window shown in results.
- Unequal observation windows: warn or align windows.
- Null/alternative hypotheses, effect size, sample size, CI, p-value, assumptions and limitations always displayed.
- Observational data is labelled **association**, never causality. Only randomized assignment supports causal language, and only when the assignment mechanism is verified.

## 9. Analytics dashboard

- Flag and environment selection; date range; metric selection; variant comparison.
- Exposure counts, conversion/error/performance metrics, effect size, CIs, significance result.
- Warnings panel: SRM, insufficient data, multiple comparisons, peeking, delayed conversion, observational status.
- Historical comparisons from persisted report artifacts; no recomputation in the browser that could diverge from server results.
- All charts use persisted analysis results from `analytics_reports`; no hardcoded data.

## 10. Backend and database additions

Routes: ingest, import, event search (filtered/paginated), analysis create/get, report list, subject deletion, ingestion key management.

Tables: `ingestion_keys`, `events`, `event_imports`, `event_aggregates`, `analytics_reports`; audit events for key rotation, deletion and analysis creation.

## 11. Tests (PROPOSED)

- `events.test.ts` — schema validation, idempotency, duplicates, invalid timestamps, unknown environment, payload/rate limits.
- `import.test.ts` — CSV/JSON valid, partial failures, per-row errors.
- `correlation.test.ts` — cohort assignment, delayed conversion, mixed environment rejection, SRM detection, repeated exposure handling.
- `statistics.test.ts` — known numeric fixtures for z-test, Welch t, CIs, sample-size failures, small samples, multiple comparisons.
- `reports.test.ts` — persistence/reproducibility, observational labeling.
- API auth tests — scoped ingestion keys, revoked keys, no org token accepted.
- Frontend tests — dashboard uses real report data; warnings shown; no significance on insufficient data.

## 12. Acceptance criteria

- [ ] Event contracts validated; ingestion authenticated, idempotent, rate-limited and bounded.
- [ ] Instrumentation documented with real evaluated-variant usage; no configured-state substitution.
- [ ] Events persisted, indexed, deduplicated, retained/deleted per policy.
- [ ] Correlation joins exposure to outcomes with cohort safety checks.
- [ ] Statistical results include hypotheses, effect size, CI, sample size, assumptions and limitations.
- [ ] No significance claim when minimum requirements fail; observational results labelled association.
- [ ] Dashboard uses only persisted analysis results.
- [ ] Tests, typecheck, lint, format check and build pass; `IMPLEMENTATION_STATUS.md` updated.

## 13. Estimated remaining work

Large-to-extra-large: ingestion service, storage/retention, instrumentation docs/SDK, correlation logic, statistics with edge cases, dashboard and tests. Live verification requires a real event source; without one, live analytics remains UNVERIFIED.
