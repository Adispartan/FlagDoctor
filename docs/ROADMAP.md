# FlagDoctor — Delivery Roadmap

## Phase 0 — Project foundation (complete)

Goal: establish a clean, testable monorepo and enforce the architecture before feature work begins.

Deliverables:
- Workspace and TypeScript configuration.
- Thin package scaffolds with clear boundaries.
- Shared type/schema package.
- Formatting, linting, typechecking and test commands.
- Environment example and safe secret-handling conventions.
- Root documentation and a successful clean install/build/test workflow.

No scanner or product feature implementation in this phase.

## Phase 1 — Local CLI scanner MVP (complete)

Goal: make the core useful from a developer's terminal without requiring the dashboard server.

Sub-phase status:
- Phase 1A — local source provider, Flagsmith adapter, normalized snapshots and safe config: **complete**.
- Phase 1B — hybrid scanner with Tree-sitter JavaScript/TypeScript and Java extractors: **complete**.
- Phase 1C — deterministic rules, reports and usable CLI commands: **complete**.

Deliverables:
- Local filesystem `SourceProvider` that respects `.gitignore` and configured exclusions.
- Flagsmith Admin API adapter and normalized project/environment/feature snapshot.
- TypeScript/JavaScript extractor first; add Java extractor as the next supported extractor in this phase when feasible.
- Tree-sitter AST-based reference extraction with literal and safe-constant resolution.
- FD001 missing flag, FD002 archived reference and FD004 type mismatch.
- FD006 unresolved/dynamic reference as informational output.
- Terminal and JSON reports.
- CLI commands such as `init`, `scan`, `explain` and `matrix` as implemented incrementally.
- Tests using local fixture repositories and mocked Flagsmith responses; also verify against a real test Flagsmith project.

The detailed architecture proposes TypeScript/JavaScript and Java extractors for the CLI MVP. To manage implementation risk, make TypeScript/JavaScript the first vertical slice and preserve the extractor interface so Java can be added without redesign.

**Pulled forward from Phase 3/4:** every scan now also builds a flag → file/class/function dependency
map (`ScanReport.dependencies`), visualized in the CLI (`flagdoctor graph`) and in the web dashboard's
Flag Dependencies page. `flagdoctor analyze` compiles that map plus findings and sends it to an LLM via
Groq for misconfiguration review (`FDLLM` findings). This is narrower than the Phase 3 FlagRadar graph
(no environment comparison UI yet beyond findings) and the Phase 4 LLM resolver (this is a one-shot
analysis step, not inline name resolution) — both remain as scoped below.

## Phase 2 — Repository integrations and dashboard findings

- GitHub and GitLab source providers with read-only repository access.
- Fastify API for workspaces, connections, repository mappings and scan orchestration.
- PostgreSQL persistence and scan history.
- React dashboard pages for overview, scans, findings, flag detail and settings.
- Server-sent events for scan progress where needed.
- Pull request / merge request checks and reports after secure provider permissions are configured.

## Phase 3 — FlagRadar visualization and policy

- Dependency graph: Repository → File → Flag → Environment.
- Environment comparison matrix.
- Lifecycle/history view based on recorded scans.
- FD003 possible stale flag, gated on complete repository coverage.
- FD005 environment drift, informational unless explicit policy escalates it.
- Baseline file and finding suppression with a reason.

## Phase 4 — Advanced diagnostics

- Opt-in identity/segment evaluation tests (FD007), after confirming available Flagsmith endpoints/edition capabilities.
- Optional LLM resolver for unresolved snippets only; disabled by default and low-confidence only.
- More language/SDK extractors.
- Incremental scanning and performance improvements.

## Definition of done for every phase

- Acceptance criteria are checked.
- Tests cover the introduced behaviour and important failure paths.
- Typecheck/lint/build/test commands are run and reported truthfully.
- Documentation and examples are updated.
- No secrets or user changes are committed.
- The completion report lists limitations and the next bounded task.
