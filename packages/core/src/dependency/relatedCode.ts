import type { Layer, RelatedCode } from '@flagdoctor/shared-types';
import type { CallGraph } from '../callgraph/buildCallGraph.js';

/** Words that describe the flag itself rather than the feature it gates. */
const STOP_WORDS = new Set([
  'enabled', 'enable', 'disabled', 'disable', 'is', 'flag', 'flags', 'feature', 'features',
  'beta', 'alpha', 'new', 'old', 'legacy', 'max', 'min', 'size', 'text', 'value', 'config',
  'mode', 'use', 'get', 'set', 'has', 'the', 'and', 'of', 'for', 'to', 'on', 'off', 'show',
  'allow', 'experiment', 'test', 'temp', 'kill', 'switch', 'toggle', 'rollout',
]);

const LAYER_RANK: Record<Layer, number> = {
  controller: 0,
  service: 1,
  repository: 2,
  model: 3,
  component: 4,
  other: 5,
};

const MAX_RELATED = 8;
const MAX_FUNCTIONS = 5;
/** Substring matching is only safe for terms long enough not to match by accident. */
const MIN_SUBSTRING_TERM = 5;

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** Splits identifiers and paths on separators and camelCase/acronym boundaries. */
export function splitWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .map((word) => word.toLowerCase())
    .filter((word) => word.length > 0);
}

export function flagTerms(flagName: string): string[] {
  const terms = splitWords(flagName)
    .filter((word) => word.length >= 2 && !/^v?\d+$/.test(word) && !STOP_WORDS.has(word))
    .map(stem);
  return Array.from(new Set(terms));
}

function matches(terms: readonly string[], identifier: string): string[] {
  const words = new Set(splitWords(identifier).map(stem));
  const joined = identifier.toLowerCase().replace(/[^a-z0-9]/g, '');
  return terms.filter(
    (term) => words.has(term) || (term.length >= MIN_SUBSTRING_TERM && joined.includes(term)),
  );
}

interface Unit {
  filePath: string;
  className: string | null;
  layer: Layer;
  functions: string[];
}

/**
 * Ranks classes/files whose class name, path or function names share terms
 * with the flag name — so a flag still points at the feature it belongs to
 * (controllers, services, repositories, models) even when nothing calls it.
 * Files that already contain the flag's own checks are excluded.
 */
export function findRelatedCode(
  flagName: string | null,
  excludeFiles: readonly string[],
  callGraph: CallGraph | null | undefined,
): RelatedCode[] {
  if (flagName === null || !callGraph) return [];
  const terms = flagTerms(flagName);
  if (terms.length === 0) return [];
  const excluded = new Set(excludeFiles);

  const units = new Map<string, Unit>();
  for (const node of callGraph.nodes.values()) {
    if (excluded.has(node.filePath)) continue;
    const key = `${node.filePath}#${node.className ?? ''}`;
    const unit = units.get(key) ?? {
      filePath: node.filePath,
      className: node.className,
      layer: node.layer,
      functions: [],
    };
    unit.functions.push(node.functionName);
    units.set(key, unit);
  }

  const related: Array<RelatedCode & { byName: boolean }> = [];
  for (const unit of units.values()) {
    // Only the feature folder and file name: root segments like src/main/java say nothing.
    const localPath = unit.filePath.replace(/\.[^./]+$/, '').split('/').slice(-2).join('/');
    const matched = new Set([
      ...matches(terms, localPath),
      ...(unit.className ? matches(terms, unit.className) : []),
    ]);
    const byName = matched.size > 0;
    const matchedFunctions = unit.functions.filter((name) => {
      const hits = matches(terms, name);
      for (const hit of hits) matched.add(hit);
      return hits.length > 0;
    });
    if (matched.size === 0) continue;
    related.push({
      filePath: unit.filePath,
      className: unit.className,
      layer: unit.layer,
      matchedTerms: terms.filter((term) => matched.has(term)),
      functions: Array.from(new Set(matchedFunctions)).slice(0, MAX_FUNCTIONS),
      byName,
    });
  }

  // The first term is usually the feature/domain ("interview" in interview_create_beta);
  // when anything matches it, drop units that only match a generic later term ("create").
  const primary = terms[0]!;
  const anchored = related.some((entry) => entry.matchedTerms.includes(primary))
    ? related.filter((entry) => entry.matchedTerms.includes(primary))
    : related;

  return anchored
    .sort(
      (a, b) =>
        Number(b.byName) - Number(a.byName) ||
        b.matchedTerms.length - a.matchedTerms.length ||
        b.functions.length - a.functions.length ||
        LAYER_RANK[a.layer] - LAYER_RANK[b.layer] ||
        a.filePath.localeCompare(b.filePath),
    )
    .slice(0, MAX_RELATED)
    .map((entry) => ({
      filePath: entry.filePath,
      className: entry.className,
      layer: entry.layer,
      matchedTerms: entry.matchedTerms,
      functions: entry.functions,
    }));
}
