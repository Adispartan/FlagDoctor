# FlagDoctor — Architecture

## 1. Architectural principles

1. One diagnostic engine: CLI, dashboard and CI call `@flagdoctor/core`.
2. Core is framework-independent and owns scanning, snapshot normalization, rule evaluation, graph generation and report data.
3. Source providers abstract local folders, GitHub and GitLab.
4. Flagsmith access is isolated behind an adapter that returns normalized internal snapshots.
5. Static AST analysis is the evidence source for high-confidence code references.
6. Scans are read-only and do not execute repository code.

## 2. Target system

```text
                  +-------------------+
                  | React Dashboard   |
                  | (Vite + TypeScript)|
                  +---------+---------+
                            | REST / SSE
                            v
+-------------+   +---------+---------+   +------------------+
| Ink CLI     |-->| Fastify API       |<--| CI               |
| Commander   |   | server mode       |   | runs CLI/core    |
+------+------+   +---------+---------+   +------------------+
       |                    | enqueue (later)
       |                    v
       +----------> +-------+-------------------------------+
                    | @flagdoctor/core                      |
                    | SourceProvider -> Scanner -> Rules    |
                    | FlagsmithAdapter -> SnapshotBuilder  |
                    | GraphBuilder -> Reporters             |
                    +------------+--------------------------+
                                 |
             +-------------------+-------------------+
             |                                       |
       Local / GitHub / GitLab                 Flagsmith Admin API
       source providers                        hosted or self-hosted

Server-mode persistence (later): PostgreSQL JSONB
Server-mode background jobs (later): Redis + BullMQ
```

## 3. Monorepo layout

```text
flagdoctor/
├── CLAUDE.md
├── README.md
├── package.json
├── package-lock.json
├── tsconfig.base.json
├── packages/
│   ├── core/
│   │   └── src/
│   │       ├── source/       # SourceProvider interface + local/github/gitlab providers
│   │       ├── scan/         # prefilter, Tree-sitter, extractors, constant resolver
│   │       ├── flagsmith/    # API adapter + snapshot normalization
│   │       ├── rules/        # FD001–FD007
│   │       ├── graph/        # dependency graph builder
│   │       └── report/       # terminal, JSON, SARIF, Markdown reporters
│   ├── shared-types/        # Zod schemas and shared TypeScript contracts
│   ├── cli/                 # Commander + Ink CLI
│   ├── api/                 # Fastify API, workers and persistence (later)
│   └── web/                 # React + TypeScript dashboard (later)
├── docs/
└── prompts/
```

Keep package boundaries deliberate. Phase 0 may create thin package scaffolds, but must not pretend that future modules are implemented.

## 4. Core contracts

### FlagReference

A normalized reference should carry:

- `flagName: string | null`
- `resolution: 'literal' | 'constant' | 'dynamic' | 'llm'`
- `expectedType: 'boolean' | 'number' | 'string' | 'json' | 'unknown'`
- repository, relative file path, line, column, SDK identifier and source snippet
- optional commit identifier

### FlagSnapshot

A normalized snapshot should include the selected project, fetch timestamp and feature map. Each feature should capture its ID, archived status, type, and per-environment enabled/value information.

### Finding

A normalized finding should contain a stable ID, rule ID, severity (`error | warning | info`), confidence (`high | medium | low`), flag name, environment, optional source location, message, suggestion and origin (`ast | llm | snapshot`).

Put canonical definitions in `packages/shared-types`; do not redefine these types independently in packages.

## 5. Scanner pipeline

```text
source files
  -> extension / ignore / size filtering
  -> keyword prefilter (SDK imports and known flag-call names)
  -> Tree-sitter parse
  -> SDK-specific extractor
  -> constant resolution (literal, then safe in-scope constant)
  -> FlagReference[]
  -> unresolved dynamic references (FD006)
  -> optional, opt-in LLM suggestion (low confidence only)
```

Regex/keyword matching is only a performance prefilter. It is not sufficient evidence for a high-confidence diagnostic.

## 6. Flagsmith adapter

- Hosted base URL is configurable; self-hosted base URLs must also be supported.
- Use an Organisation API token with `Authorization: Api-Key ...` for Admin API reads.
- Keep the token out of browser bundles, logs, persisted plaintext and repository config.
- The Admin API token is not the same as the client-side environment key.
- Normalize organisation/project/environment/feature responses into internal types.
- Handle pagination, rate limits, retry/backoff and API errors in the adapter.
- Cache a configuration snapshot for a scan where appropriate.
- Verify exact endpoint fields against the Flagsmith instance's current API docs before implementation.

## 7. Source providers

Use one `SourceProvider` interface for local, GitHub and GitLab sources. It should expose source/ref resolution, file listing and file reading. Implement local source first. Remote providers should fetch a bounded archive for a commit rather than make an API request for every file where possible.

Never execute code in a scanned repository. Respect ignore/exclude patterns, skip binaries, enforce file-count/file-size limits, and clean temporary remote checkouts.

## 8. Server mode and data persistence

Later server mode uses Fastify REST endpoints and server-sent events for scan progress. PostgreSQL stores workspaces, connections, repository/environment mappings, scans, references, snapshots, findings and suppressions. Redis/BullMQ handles longer-running scans. Do not introduce these operational dependencies in Phase 0 unless required for a working scaffold.

## 9. Dashboard and graph semantics

The dashboard is a client for core/API results, not a second diagnostic engine. Use React Flow for the graph. Nodes represent repositories, files, flags and environments; edges represent detected source references and explicit environment mappings. They do not represent runtime call volume or actual user exposure.
