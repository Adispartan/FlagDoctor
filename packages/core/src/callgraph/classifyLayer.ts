import type { Layer } from './types.js';

const CONTROLLER_ANNOTATIONS = new Set(['Controller', 'RestController']);
const SERVICE_ANNOTATIONS = new Set(['Service']);
const REPOSITORY_ANNOTATIONS = new Set(['Repository']);
const MODEL_ANNOTATIONS = new Set(['Entity', 'Document', 'Table']);
const COMPONENT_ANNOTATIONS = new Set(['Component', 'Configuration', 'Injectable', 'Bean']);

const NAME_PATTERNS: ReadonlyArray<[RegExp, Layer]> = [
  [/Controller$/, 'controller'],
  [/(ServiceImpl|Service)$/, 'service'],
  [/(Repository|Dao)$/, 'repository'],
  [/(Entity|Model)$/, 'model'],
];

const PATH_PATTERNS: ReadonlyArray<[RegExp, Layer]> = [
  [/\bcontrollers?\b/, 'controller'],
  [/\bservices?\b/, 'service'],
  [/\b(repositories|repository|dao)\b/, 'repository'],
  [/\b(models?|entities|entity)\b/, 'model'],
];

/**
 * Best-effort architectural layer for a class/file: Spring-style annotations
 * first, then common naming suffixes, then folder conventions. Unknown
 * classes are 'other' rather than a guess with no supporting evidence.
 */
export function classifyLayer(
  className: string | null,
  annotations: readonly string[],
  filePath: string,
): Layer {
  if (annotations.some((name) => CONTROLLER_ANNOTATIONS.has(name))) return 'controller';
  if (annotations.some((name) => SERVICE_ANNOTATIONS.has(name))) return 'service';
  if (annotations.some((name) => REPOSITORY_ANNOTATIONS.has(name))) return 'repository';
  if (annotations.some((name) => MODEL_ANNOTATIONS.has(name))) return 'model';
  if (annotations.some((name) => COMPONENT_ANNOTATIONS.has(name))) return 'component';

  if (className) {
    for (const [pattern, layer] of NAME_PATTERNS) {
      if (pattern.test(className)) return layer;
    }
  }

  const lowerPath = filePath.toLowerCase();
  for (const [pattern, layer] of PATH_PATTERNS) {
    if (pattern.test(lowerPath)) return layer;
  }

  return 'other';
}
