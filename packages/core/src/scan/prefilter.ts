import type { ScanLanguage } from './types.js';

const LANGUAGE_BY_EXTENSION: Record<string, ScanLanguage> = {
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.java': 'java',
};

const BASE_KEYWORDS = [
  'flagsmith',
  'hasfeature',
  'getvalue',
  'isfeatureenabled',
  'getfeaturevalue',
  'createflagsmithinstance',
];

export function languageForFile(relativePath: string): ScanLanguage | null {
  const dot = relativePath.lastIndexOf('.');
  if (dot < 0) return null;
  return LANGUAGE_BY_EXTENSION[relativePath.slice(dot).toLowerCase()] ?? null;
}

/**
 * Cheap text prefilter only: it may never produce a reference. The AST
 * extractor is the sole authority for high-confidence references.
 */
export function passesPrefilter(content: string, wrapperNames: readonly string[]): boolean {
  const lower = content.toLowerCase();
  if (BASE_KEYWORDS.some((keyword) => lower.includes(keyword))) return true;
  return wrapperNames.some((name) => lower.includes(name.toLowerCase()));
}
