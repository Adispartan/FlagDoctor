# HY4 Prompt — Phase 1B: Tree-sitter Scanner and SDK Extractors

You are working in `D:\Projects\FlagOps` on FlagDoctor. Read `AGENTS.md`, `CLAUDE.md`, the architecture/product/decision docs and `docs/phases/PHASE_1_CLI_MVP.md`. Review the accepted Phase 1A implementation and its completion report. Inspect Git status and recent commits before changing anything.

## Project tooling constraint

Use **npm only**. Preserve npm workspaces and `package-lock.json`. Do not use pnpm or Yarn, do not install project tools globally, and install any new dependency locally in the correct workspace. Run all repository checks with the existing root npm scripts.

## Goal
Implement the static scanning pipeline and JavaScript/TypeScript + Java SDK extractors, using the Phase 1A `SourceProvider` and the architecture's shared contracts. Do not implement rules, CLI commands or dashboard UI in this prompt.

## Requirements

1. Use a fast keyword prefilter only to skip irrelevant files; keyword/regex matches must never be emitted as authoritative references.
2. Use Tree-sitter AST parsing as the source of truth. Choose Node-compatible Tree-sitter packages/grammars that work with the repository's supported Node version and npm setup. Keep language grammars and SDK extractors modular.
3. Implement extractors for JavaScript, TypeScript and Java, scoped to known Flagsmith SDK call patterns. Verify method names against the actual supported SDK APIs/documentation; do not infer that any generic method called `hasFeature` necessarily belongs to Flagsmith.
4. Extract at least:
   - literal feature names;
   - safe constant/identifier names resolved within the same file and limited scope;
   - dynamic expressions represented with `flagName: null` and `resolution: 'dynamic'`.
5. Preserve repository-relative file, line, column, SDK/method identity, snippet (bounded/redacted), expected type and optional commit metadata in `FlagReference`.
6. Infer boolean expected type for supported boolean checks such as `hasFeature`/`isFeatureEnabled` only where confirmed for that SDK. Infer value types only where static syntax proves them (e.g. typed assignment or registered wrapper). Otherwise use `unknown`.
7. Add a wrapper registry if it fits the architecture: wrapper name, argument index and expected type. Validate config shape. Do not build an LLM resolver; it is explicitly excluded and off by default.
8. Parse errors in an individual file must be captured as scan diagnostics and must not abort unrelated files. Never execute scanned code, import modules, run builds, install dependencies or evaluate repository scripts.
9. Add file-size and file-count guardrails and cancellation/error propagation where practical.
10. Keep scanner code in `@flagdoctor/core`; keep shared output types in `@flagdoctor/shared-types`. Do not duplicate the scanner in the CLI/API packages.

## Tests
Create fixtures for each supported language covering:
- supported SDK import + literal reference;
- irrelevant text/comments/string that should not become a reference;
- multiple references and exact line/column positions;
- same-file constant resolution;
- unsupported or dynamic expression => unresolved;
- unrelated methods with the same name => ignored;
- malformed syntax => file-level diagnostic without whole-scan failure;
- expected type inference and unknown fallback.

Tests must be deterministic and offline. Do not require a Flagsmith token.

## Out of scope
No FD001–FD007 rules, Flagsmith network integration changes, CLI commands/reports, React dashboard, database, Redis, GitHub/GitLab, CI, or LLM.

## Verification
Run actual results for:

```bash
npm run build
npm run typecheck
npm run lint
npm run test
npm run format:check
```

Add focused tests for each grammar/extractor and confirm all existing Phase 1A tests still pass.

## Git workflow — mandatory
Inspect current Git status first. After implementation and successful verification, review the diff, create one meaningful commit (for example `feat(core): add Tree-sitter flag reference extraction`) and push to `origin/main`. Never force-push. If verification or push fails, report precisely and stop. Do not start Phase 1C.

## Completion report
Report the Tree-sitter packages/versions selected and why, SDK call patterns actually supported, constant resolution limits, file safety limits, tests and actual results, commit hash, push result and limitations. Stop after Phase 1B.
