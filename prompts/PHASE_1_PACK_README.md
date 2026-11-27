# FlagDoctor Phase 1 — CLI MVP

This packet is the implementation guide for Phase 1 of FlagDoctor in the `FlagOps` repository.

## How to use

1. Copy `docs/phases/PHASE_1_CLI_MVP.md` into `D:\Projects\FlagOps\docs\phases\`.
2. Copy the three prompt files into `D:\Projects\FlagOps\prompts\`.
3. Open `D:\Projects\FlagOps` in HY4.
4. Run the prompts in order: **1A → 1B → 1C**. Do not give all three to the agent at once.
5. Review each completion report and the pushed commit before starting the next prompt.

Each prompt requires HY4 to run the appropriate checks, create a meaningful commit, and push the completed work to `origin/main`. If push or verification fails, the agent must report that honestly and stop rather than claim completion.

## Phase 1 boundaries

Phase 1 is a local CLI MVP. It does **not** include the web dashboard, database, Redis/BullMQ, authentication, GitHub/GitLab providers, webhooks, CI pull-request annotations, or LLM resolution. Those remain later roadmap work.

The three prompts divide the Phase 1 target into independently reviewable pieces:

- **1A:** Local source provider, Flagsmith Management API adapter, normalized snapshots, configuration and safe credentials.
- **1B:** Hybrid scanner with Tree-sitter AST extractors for JavaScript/TypeScript and Java, plus conservative constant resolution.
- **1C:** Diagnostic rules, reports, and usable CLI commands.

The architecture document remains the source of truth. The agent must inspect the current repository docs before implementation and reconcile this packet with the actual files rather than blindly overwriting them.
