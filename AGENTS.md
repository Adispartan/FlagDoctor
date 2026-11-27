# Agent Instructions — FlagOps / FlagDoctor

These rules are persistent for every coding agent working in this repository. Read them before starting any task.

## Before implementing

- Read `README.md`, `CLAUDE.md` and the relevant documents in `docs/` (especially `ARCHITECTURE.md`, `ROADMAP.md`, phase documents and `DECISIONS.md`).
- Follow `docs/ARCHITECTURE.md` and `docs/ROADMAP.md`. Preserve package boundaries and the shared `@flagdoctor/core` engine.
- Inspect the repository state, including `git status`, before editing. Preserve existing work.
- Implement only the requested phase or task. Do not add future-phase features "for convenience".

## Implementation standards

- Never introduce unnecessary dependencies. Prefer deterministic, testable implementations.
- Do not skip tests and never fabricate test results. Report the exact commands run and their real outcomes.
- Run relevant formatting, lint, typecheck, tests and builds; fix failures caused by your changes.
- Never expose or commit secrets. Keep `.env.example` values blank; tokens remain local/server-side only.
- Maintain the existing architecture: CLI, API/dashboard and CI call `@flagdoctor/core`; core stays framework-independent.

## Mandatory GitHub workflow (hackathon project)

Meaningful Git history matters. For every future implementation prompt:

1. Inspect `git status` before starting.
2. Implement the assigned task.
3. Run relevant tests, linting, typechecking and builds.
4. Review the changes (`git status`, `git diff`).
5. Create a meaningful commit with a descriptive conventional commit message (for example `feat: add local source provider`, `fix: ...`, `docs: ...`, `chore: ...`).
6. Push the completed work to the GitHub repository.
7. Report the commit hash and push status.

Do not create artificial commits just to inflate commit counts; each commit must represent meaningful work. Never push incomplete or failing work as completed. Never force-push or overwrite remote history without explicit authorization. If a push fails, report the exact reason and leave the local commit intact.

## Package manager

This repository uses **npm workspaces**. Use `npm install`, `npm run ...` and `npm --workspace ...`. Do not reintroduce pnpm or other package managers without an explicit user instruction.
