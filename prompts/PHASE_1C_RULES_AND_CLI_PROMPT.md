# HY4 Prompt — Phase 1C: Diagnostic Rules, CLI and Reports

You are working in `D:\Projects\FlagOps` on FlagDoctor. Read `AGENTS.md`, `CLAUDE.md`, the architecture/product/decision docs and `docs/phases/PHASE_1_CLI_MVP.md`. Review the accepted Phase 1A and 1B implementations and their reports. Inspect Git status and recent commits before making changes.

## Project tooling constraint

Use **npm only**. Preserve npm workspaces and `package-lock.json`. Do not use pnpm or Yarn, do not install project tools globally, and install any new dependency locally in the correct workspace. Run all repository checks with the existing root npm scripts.

## Goal
Complete the Phase 1 local CLI MVP by implementing the deterministic diagnostic rules, terminal/JSON reporters and CLI commands. Both report formats must consume the same core findings so they cannot disagree.

## Required rules

Implement and test:

- **FD001 Missing flag:** A resolved literal/constant reference is not present in a successfully fetched selected-project snapshot. Include exact source location and optional close-name suggestion. A suggestion is not an automatic correction.
- **FD002 Archived flag referenced:** A resolved code reference matches a feature marked archived.
- **FD004 Type mismatch:** Emit only when expected type is statically known and the normalized configuration value is demonstrably incompatible. Respect SDK/config semantics; when uncertain, downgrade to warning or omit a confirmed mismatch.
- **FD006 Dynamic reference:** Dynamic/unresolved references become informational findings, not errors, with `flagName: null` where appropriate.

Rules must not treat disabled flags as errors. A Flagsmith request failure, wrong project/environment, incomplete pagination or malformed snapshot must not produce false FD001 findings. Represent connection/configuration failures separately.

## CLI requirements

Use the architecture's Commander + Ink direction, while ensuring plain non-TTY operation. Keep CLI presentation thin; it calls `@flagdoctor/core`.

At minimum implement:

```bash
flagdoctor init
flagdoctor scan --env development
flagdoctor scan --env production
flagdoctor scan --env production --format json
```

- `init` writes a safe starter `flagdoctor.yaml` without secrets and explains how to set `FLAGSMITH_TOKEN`.
- `scan` reads config, invokes LocalProvider, scanner, Flagsmith snapshot adapter and rule engine, then reports results.
- Use the configured environment-to-environment-key mapping; never assume a branch name equals a Flagsmith environment.
- Support explicit target root/config path where appropriate.
- Interactive output can use Ink, but `--ci`, JSON output and non-TTY execution must not prompt.
- JSON output is stable, versioned if appropriate, documented and suitable for CI.
- Terminal output includes repository/scan context, selected environment, summary counts, rule, severity, confidence, flag, file/line/column, message and suggestion.
- Exit codes: `0` clean or warning/info only; `1` confirmed errors; `2` configuration, credential, API or scan setup failure. FD006 alone must not return 1.
- Avoid printing source snippets or credentials unnecessarily.

## Tests
- Unit tests for each rule including positive and negative cases.
- Test that disabled flags are not errors.
- Test missing/partial API snapshot fails safely and does not create FD001 false positives.
- Test `init` never writes tokens.
- CLI integration tests for terminal output, JSON schema, non-TTY behavior and exit codes.
- Add a complete offline end-to-end test using a local source fixture and mocked Flagsmith API responses.
- Ensure terminal and JSON output represent identical findings.

## Out of scope
No dashboard pages, API server, DB, Redis/BullMQ, GitHub/GitLab integration, webhooks/PR annotations, FD003 stale detection as a confirmed finding, FD005 policy drift, FD007 identity targeting tests or LLM resolver.

## Verification
Run actual results for:

```bash
npm run build
npm run typecheck
npm run lint
npm run test
npm run format:check
```

Also manually demonstrate the CLI against fixture data and document the optional manual smoke-test procedure for a real Flagsmith account. Never include a real token in docs or test logs.

## Git workflow — mandatory
Inspect Git status before work. After implementation and passing checks, review the diff, create one meaningful commit (for example `feat(cli): add FlagDoctor diagnostics and local scan command`) and push to `origin/main`. Never force-push. If tests or push fail, explain accurately and stop. Do not begin Phase 2.

## Completion report
Provide supported CLI commands, rule semantics, JSON example/schema, exit-code behavior, actual test results, manual smoke-test instructions, commit hash, push result, known limitations and explicit confirmation that no Phase 2+ functionality was added. Stop after Phase 1C.
