# Phase 0 — Project Foundation

**Status:** Complete  
**Objective:** Create the FlagDoctor monorepo foundation without implementing product features.

## Scope

### 1. Inspect before editing

- Inspect the current working directory and existing files.
- If a project already exists, preserve its conventions and user work where compatible.
- Do not overwrite or delete existing work without explaining why and obtaining approval.
- Report any conflict between the existing repository and this specification before making a large structural change.

### 2. Monorepo and packages

Create or align the workspace to this logical structure:

```text
packages/
  core/
  shared-types/
  cli/
  api/
  web/
```

Use a consistent Node.js/TypeScript workspace. This repository uses npm workspaces. Create only minimal package manifests and entry points needed to prove workspace linking and package boundaries. Do not add full feature implementations.

### 3. TypeScript and quality tooling

- Strict TypeScript configuration with a shared base config.
- Consistent lint and formatting setup.
- A test runner and a trivial smoke test for each package where appropriate.
- Root scripts for install/build/typecheck/lint/test (adapt names to the chosen tooling and document them).
- Ensure packages can be typechecked and the workspace can be built from the root.

### 4. Shared contracts foundation

Create the initial shared-types package with only foundational, source-aligned types/schemas:

- `Severity`: `error | warning | info`.
- `Confidence`: `high | medium | low`.
- `ExpectedType`: `boolean | number | string | json | unknown`.
- `ReferenceResolution`: `literal | constant | dynamic | llm`.
- `FindingOrigin`: `ast | llm | snapshot`.

Do not implement scanning or diagnostic rules in this phase. Placeholder package exports are acceptable; avoid speculative abstractions that the architecture does not require.

### 5. Environment and secret conventions

- Add `.env.example` containing variable names only, with no real values. At minimum document the future `FLAGSMITH_TOKEN` variable and configurable Flagsmith base URL if the project uses one.
- Ensure `.env`, local credentials and generated secret files are ignored by Git.
- Document that the Flagsmith Organisation API token is never browser-side and never committed/logged.
- Do not ask the user to paste tokens into source files or chat.

### 6. Documentation

- Keep root `README.md` concise and accurate.
- Keep `CLAUDE.md` as the persistent coding-agent instruction file.
- Preserve/update the product, architecture, roadmap and decision documents.
- Add a short local development section with actual commands that work after setup.

## Out of scope

Do not implement any of the following in Phase 0:

- Flagsmith HTTP/API integration.
- Repository scanning, Tree-sitter parsing or language extractors.
- FD001–FD007 rule implementations.
- CLI commands beyond minimal package bootstrapping/help output.
- Dashboard screens or visual graph.
- GitHub/GitLab integrations, OAuth, webhooks or PR comments.
- PostgreSQL schema/migrations, Redis or BullMQ workers.
- Authentication or multi-tenant production infrastructure.
- LLM integration.

## Acceptance criteria

- [x] Existing repository inspected and user changes preserved.
- [x] Monorepo/workspace installs successfully.
- [x] All planned packages exist with clear package boundaries.
- [x] Shared TypeScript configuration is strict and reused.
- [x] Shared-types package exports the foundational types.
- [x] Root lint, typecheck, test and build commands are defined and work.
- [x] At least one smoke test passes.
- [x] `.env.example` exists and real secrets are ignored.
- [x] README documents prerequisites and working commands.
- [x] No out-of-scope product feature has been implemented.
- [x] Claude reports exact commands run and their results.

## Completion report format

1. Repository state found before changes.
2. Workspace/package structure created or modified.
3. Important configuration decisions and dependencies.
4. Files created/changed.
5. Commands run and pass/fail results.
6. Known limitations or choices requiring user input.
7. Recommended next task: Phase 1, first vertical slice (local source + Flagsmith snapshot contract + TypeScript/JavaScript reference extraction).
