# Claude Prompt — Execute FlagDoctor Phase 0

You are working on **FlagDoctor**. Before making changes, read `CLAUDE.md`, `README.md`, `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md` and `docs/phases/PHASE_0_FOUNDATION.md`.

Your task is to implement **Phase 0 — Project Foundation only**.

## Required workflow

1. Inspect the existing repository, current Git status, package manager, files and tooling before editing. Do not assume this is an empty directory.
2. Briefly report the current repository state and your intended Phase 0 changes. Identify conflicts or missing prerequisites before proceeding.
3. Preserve existing user work. Do not delete, overwrite or broadly refactor unrelated files.
4. Implement the Phase 0 acceptance criteria in `docs/phases/PHASE_0_FOUNDATION.md`.
5. Keep the architecture aligned with `docs/ARCHITECTURE.md`: TypeScript monorepo; `core`, `shared-types`, `cli`, `api` and `web` packages; core must remain framework-independent.
6. Use npm workspaces. Do not change package managers without a clear reason.
7. Create thin package scaffolds only. This phase is foundation work, not product feature work.
8. Add the foundational shared types listed in the Phase 0 document, with Zod schemas where appropriate.
9. Add strict shared TypeScript configuration, formatting/linting, test tooling and root scripts. Keep the toolchain compatible and avoid unnecessary dependencies.
10. Add `.env.example` and safe Git ignore rules. Never request, invent, write, expose or log real secrets.
11. Run the relevant install/build/typecheck/lint/test commands. Fix failures caused by your changes. Do not claim a command passed unless you actually ran it.
12. Update documentation with the commands that truly work.

## Hard boundaries

Do **not** implement Flagsmith API calls, source scanning, Tree-sitter parsing, language extractors, diagnostic rules, actual CLI functionality, dashboard screens, GitHub/GitLab integrations, database persistence, Redis/BullMQ, authentication or LLM features. These belong to later phases.

Do not add fake/mock product functionality just to make the app appear complete. Minimal package smoke tests and placeholder entry points are fine when clearly labelled.

## Final response

When finished, report:

- Repository state discovered.
- What you implemented and why.
- Exact files created/modified.
- Dependencies added and the reason for each significant one.
- Commands executed and their actual results.
- Any failures, caveats or incomplete acceptance criteria.
- Confirmation that out-of-scope features were not implemented.
- Recommended next bounded task for Phase 1.

Start by inspecting the repository. Do not begin with code generation before inspection.
