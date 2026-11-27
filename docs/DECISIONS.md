# FlagDoctor — Engineering Decisions

This file records decisions that should remain stable unless explicitly revisited.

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
