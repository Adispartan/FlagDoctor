# FlagDoctor — Product Specification

## 1. Problem

A codebase can compile successfully while referring to feature flags that do not exist in the selected Flagsmith project or environment. A flag may be misspelled, archived, configured differently in another environment, or have a value incompatible with the type expected by the code.

The Flagsmith dashboard can show configured flags, and source code can show references, but developers need a reliable way to compare the two and receive evidence-backed diagnostics.

## 2. Product promise

**Does my code agree with the feature-flag configuration in this environment, and can I prove where it doesn't?**

FlagDoctor complements Flagsmith. It does not replace the Flagsmith dashboard, operate as a feature-flag service, or manage releases.

## 3. Primary workflow

1. Select a source repository (initially a local folder).
2. Connect to a Flagsmith instance using an Organisation API token.
3. Select the Flagsmith project and environment to inspect.
4. Map the repository/ref to the intended Flagsmith environment explicitly.
5. Scan source files without executing repository code.
6. Fetch and normalize a Flagsmith configuration snapshot.
7. Run deterministic diagnostic rules against references and the snapshot.
8. Review findings with exact source locations, severity, confidence and suggestions.
9. Export terminal, JSON or SARIF output; later, use the same engine in the dashboard and CI.

## 4. Diagnostic rules

| Rule | Name | Detection | Default severity |
|---|---|---|---|
| FD001 | Missing flag | A literal/constant code reference is absent from the selected project's feature snapshot. Include a possible-name suggestion where useful. | Error |
| FD002 | Archived flag referenced | Code references a feature marked archived. | Error |
| FD003 | Possibly stale flag | A configured feature has no references across all repositories included in the scan workspace. Only trustworthy when repository coverage is complete. | Warning |
| FD004 | Type mismatch | A statically known expected type is incompatible with the environment value. | Error when statically proven; otherwise warning |
| FD005 | Environment drift | A feature is missing or differs between mapped environments. Treat as informational unless a user-defined policy says otherwise. | Info |
| FD006 | Dynamic/unresolved reference | A flag call is found but the name cannot be determined statically. Report it as unresolved, not as a guessed name. | Info |
| FD007 | Targeting test mismatch | An opt-in identity/segment evaluation does not match an explicitly expected result. | Error for the tested scenario |

A disabled flag is not an error by itself. An environment difference is not automatically a defect. An unreferenced flag is not proof that it is safe to delete.

## 5. Finding requirements

A finding should include:

- Stable finding ID.
- Rule ID, severity and confidence.
- Flag name (nullable when unresolved).
- Environment.
- Repository and source file/line/column when applicable.
- Clear evidence-based message.
- Actionable suggestion where possible.
- Origin, such as AST analysis, snapshot comparison or optional LLM suggestion.
- Suppression state/reason when baseline or suppression support is implemented.

## 6. Supported scanning behaviour

- Use a fast keyword/SDK-call prefilter to skip irrelevant files.
- Use Tree-sitter AST parsing and SDK-specific extractors as the source of truth for high-confidence findings.
- Resolve string literals and safe constants within the supported scope.
- Treat runtime-computed names as unresolved unless a deterministic resolver can prove them.
- Optional LLM assistance may only examine explicitly unresolved snippets, must be opt-in, and must be labelled low confidence. It must never block CI.

## 7. Product surfaces

### CLI

Proposed commands:

```bash
flagdoctor init
flagdoctor scan --env development
flagdoctor scan --env production
flagdoctor scan --env production --format json
flagdoctor explain new_payment_flow --env production
flagdoctor matrix
```

The CLI should work in local mode without requiring the dashboard server.

### Dashboard

Planned sections: Overview, Scans, Findings, Flag detail, Graph, Matrix and Settings. It should consume the same core results as the CLI.

### FlagRadar visualizations

- Dependency graph: Repository → File → Flag → Environment. Edges represent statically detected references, not runtime traffic.
- Environment matrix: per-flag presence/status/value by mapped environment, including fetch failures and intentional differences.
- Lifecycle view: timeline of observed scan states. Do not present it as proof of deployment or user exposure.

## 8. Explicit non-goals for the initial MVP

- Replacing Flagsmith or its dashboard.
- Writing/toggling remote flags during scans.
- Executing source repository code or package scripts.
- Claiming to know runtime traffic from static references.
- Treating all disabled flags or environment differences as errors.
- Automatically deleting flags or opening pull requests without a later explicit, reviewable workflow.
- LLM-based guesses as blocking diagnostics.
