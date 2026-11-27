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
export { FlagsmithAdapterError, redact } from './flagsmith/errors.js';
export { buildFlagSnapshot, normalizeFeatureType } from './flagsmith/normalize.js';

export {
  FlagdoctorConfigError,
  loadFlagdoctorConfig,
  parseFlagdoctorConfig,
} from './config/loadConfig.js';
