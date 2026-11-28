/** Placeholder marker retained from Phase 0. */
export const CORE_PHASE = 'foundation' as const;

export function describeCore(): string {
  return `@flagdoctor/core (${CORE_PHASE})`;
}

export type { SourceFile, SourceProvider } from './source/SourceProvider.js';
export { LocalProvider } from './source/LocalProvider.js';
export { createIgnoreMatcher, toPosixPath } from './source/gitignore.js';

export { scanSources } from './scan/Scanner.js';
export type { ScannerOptions } from './scan/Scanner.js';
export { languageForFile, passesPrefilter } from './scan/prefilter.js';
export { parseSource } from './scan/parser.js';
export type { ScanDiagnostic, ScanLanguage, ScanResult } from './scan/types.js';

export { FlagsmithAdapter } from './flagsmith/FlagsmithAdapter.js';
export type { FlagsmithAdapterOptions } from './flagsmith/FlagsmithAdapter.js';
export { FlagsmithHttpClient, normalizeBaseUrl, readTokenFromEnv } from './flagsmith/client.js';
export type { FetchLike, HttpClientOptions } from './flagsmith/client.js';
export { FlagsmithAdapterError, errorMessage, redact } from './flagsmith/errors.js';
export { buildFlagSnapshot, normalizeFeatureType } from './flagsmith/normalize.js';

export {
  FlagdoctorConfigError,
  loadFlagdoctorConfig,
  parseFlagdoctorConfig,
} from './config/loadConfig.js';
export { loadEnvFile, upsertEnvVar } from './config/env.js';
export { formatFlagdoctorConfig } from './config/formatConfig.js';

export { FlagsmithDiscovery } from './flagsmith/discovery.js';
export type {
  FlagsmithDiscoveryOptions,
  FlagsmithEnvironmentOption,
  FlagsmithProjectOption,
} from './flagsmith/discovery.js';

export {
  DEFAULT_FLAGSMITH_BASE_URL,
  findingSchema,
  scanReportSchema,
} from '@flagdoctor/shared-types';
export type {
  Finding,
  FlagdoctorConfig,
  FlagReference,
  FlagSnapshot,
  ScanReport,
} from '@flagdoctor/shared-types';
export { evaluateFindings } from './rules/evaluate.js';
export type { EvaluateOptions } from './rules/evaluate.js';
export { runDiagnosticScan } from './engine/runScan.js';
export type { RunScanOptions } from './engine/runScan.js';
export { formatJsonReport } from './report/json.js';
export { formatTerminalReport } from './report/terminal.js';
export { formatDependencyTree } from './report/dependencyTree.js';

export { buildDependencyGraph } from './dependency/buildDependencyGraph.js';
export type { BuildDependencyGraphOptions } from './dependency/buildDependencyGraph.js';
export {
  dependencySiteSchema,
  flagDependencySchema,
  flagDependencyStatusSchema,
  impactNodeSchema,
  layerSchema,
} from '@flagdoctor/shared-types';
export type {
  DependencySite,
  FlagDependency,
  FlagDependencyStatus,
  ImpactNode,
  Layer,
} from '@flagdoctor/shared-types';

export { buildCallGraph, findCallees, findCallers } from './callgraph/buildCallGraph.js';
export type { BuildCallGraphOptions, CallGraph } from './callgraph/buildCallGraph.js';
export { classifyLayer } from './callgraph/classifyLayer.js';

export {
  buildAnalysisContext,
  DEFAULT_CONTEXT_MAX_CHARS,
  fitAnalysisContext,
} from './llm/buildAnalysisContext.js';
export type { AnalysisContext, AnalysisContextFlag, AnalysisContextFinding } from './llm/buildAnalysisContext.js';
export {
  DEFAULT_GROQ_BASE_URL,
  DEFAULT_GROQ_MODEL,
  GroqClient,
  readGroqApiKeyFromEnv,
} from './llm/groqClient.js';
export type { GroqAnalysisResult, GroqClientOptions } from './llm/groqClient.js';
export { GroqAdapterError } from './llm/errors.js';
export type { GroqErrorKind } from './llm/errors.js';
export { analyzeReport } from './llm/analyzeReport.js';
export type { AnalyzeReportResult } from './llm/analyzeReport.js';
export { extractJsonObject, stripReasoning } from './llm/groqClient.js';
