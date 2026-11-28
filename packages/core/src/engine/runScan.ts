import {
  DEFAULT_FLAGSMITH_BASE_URL,
  flagSnapshotSchema,
  type AdapterErrorKind,
  type FlagdoctorConfig,
  type ScanReport,
  type WrapperDefinitionInput,
} from '@flagdoctor/shared-types';
import { buildCallGraph, type CallGraph } from '../callgraph/buildCallGraph.js';
import { buildDependencyGraph } from '../dependency/buildDependencyGraph.js';
import { FlagsmithAdapter } from '../flagsmith/FlagsmithAdapter.js';
import type { FetchLike } from '../flagsmith/client.js';
import { FlagsmithAdapterError, errorMessage, redact } from '../flagsmith/errors.js';
import { evaluateFindings } from '../rules/evaluate.js';
import { scanSources } from '../scan/Scanner.js';
import type { SourceProvider } from '../source/SourceProvider.js';

export interface RunScanOptions {
  readonly provider: SourceProvider;
  readonly config: FlagdoctorConfig;
  readonly token: string;
  /** Selected alias reported to users, e.g. "production". */
  readonly environment: string;
  /** Resolved Flagsmith environment name or client key. */
  readonly environmentKey: string;
  readonly fetchImpl?: FetchLike;
  readonly wrappers?: readonly WrapperDefinitionInput[];
  readonly repository?: string | null;
  readonly commit?: string | null;
  readonly signal?: AbortSignal;
}

/**
 * Core scan orchestration. A failed or malformed snapshot produces a failed
 * report with no rule findings, so FD001 can never be inferred from missing data.
 */
export async function runDiagnosticScan(options: RunScanOptions): Promise<ScanReport> {
  const scan = await scanSources({
    provider: options.provider,
    wrappers: options.wrappers,
    signal: options.signal,
  });

  let snapshot = null;
  let scanError: { kind: AdapterErrorKind; message: string } | null = null;
  try {
    const adapter = new FlagsmithAdapter({
      token: options.token,
      baseUrl: options.config.flagsmith.baseUrl ?? DEFAULT_FLAGSMITH_BASE_URL,
      project: options.config.flagsmith.project,
      environment: options.environmentKey,
      fetchImpl: options.fetchImpl,
    });
    const raw = await adapter.fetchSnapshot();
    snapshot = flagSnapshotSchema.parse(raw);
  } catch (error) {
    if (error instanceof FlagsmithAdapterError) {
      scanError = { kind: error.kind, message: error.message };
    } else {
      scanError = {
        kind: 'invalid_response',
        message: redact(errorMessage(error), [options.token]),
      };
    }
  }

  const findings =
    snapshot && !scanError
      ? evaluateFindings({
          references: scan.references,
          snapshot,
          environment: options.environment,
          repository: options.repository,
        })
      : [];

  const incompleteScan = scan.diagnostics.some(
    (diagnostic) => diagnostic.kind === 'parse_error' || diagnostic.kind === 'read_error',
  );
  const status = scanError ? 'failed' : incompleteScan ? 'partial' : 'completed';

  const errors = findings.filter((finding) => finding.severity === 'error').length;
  const warnings = findings.filter((finding) => finding.severity === 'warning').length;
  const info = findings.filter((finding) => finding.severity === 'info').length;

  // Best-effort: a call-graph failure never breaks the deterministic scan result.
  let callGraph: CallGraph | null = null;
  if (scan.references.length > 0) {
    try {
      callGraph = await buildCallGraph({ provider: options.provider, signal: options.signal });
    } catch {
      callGraph = null;
    }
  }
  const dependencies = buildDependencyGraph({ references: scan.references, snapshot, callGraph });

  return {
    schemaVersion: 1,
    status,
    project: snapshot ? { id: snapshot.project.id, name: snapshot.project.name } : null,
    environment: options.environment,
    fetchedAt: snapshot?.fetchedAt ?? null,
    repository: options.repository ?? null,
    commit: options.commit ?? null,
    summary: {
      errors,
      warnings,
      info,
      total: findings.length,
      scannedFiles: scan.scannedFiles,
      skippedFiles: scan.skippedFiles,
    },
    findings,
    diagnostics: scan.diagnostics,
    error: scanError,
    dependencies,
  };
}
