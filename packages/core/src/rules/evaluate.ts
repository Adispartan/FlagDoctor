import { createHash } from 'node:crypto';
import {
  RESERVED_SDK_IDENTIFIERS,
  type ExpectedType,
  type Finding,
  type FindingOrigin,
  type FlagReference,
  type FlagSnapshot,
} from '@flagdoctor/shared-types';

export interface EvaluateOptions {
  readonly references: readonly FlagReference[];
  readonly snapshot: FlagSnapshot;
  /** Selected alias/name reported to users. */
  readonly environment: string;
  readonly repository?: string | null;
}

function findingId(ruleId: string, reference: FlagReference): string {
  const material = [
    ruleId,
    reference.flagName ?? '',
    reference.filePath,
    reference.line,
    reference.column,
    reference.method,
  ].join('|');
  return `fd-${createHash('sha256').update(material).digest('hex').slice(0, 12)}`;
}

function toFinding(
  reference: FlagReference,
  ruleId: 'FD001' | 'FD002' | 'FD004' | 'FD006',
  severity: 'error' | 'warning' | 'info',
  confidence: 'high' | 'medium' | 'low',
  message: string,
  suggestion: string | null,
  origin: FindingOrigin,
  environment: string,
  repository: string | null,
): Finding {
  return {
    id: findingId(ruleId, reference),
    ruleId,
    severity,
    confidence,
    flagName: reference.flagName,
    environment,
    repository: repository ?? reference.repository,
    filePath: reference.filePath,
    line: reference.line,
    column: reference.column,
    message,
    suggestion,
    origin,
  };
}

function editDistance(left: string, right: string): number {
  const rows = left.length + 1;
  const columns = right.length + 1;
  const previous = Array.from({ length: columns }, (_, index) => index);
  const current = new Array<number>(columns).fill(0);
  for (let row = 1; row < rows; row += 1) {
    current[0] = row;
    for (let column = 1; column < columns; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      current[column] = Math.min(
        (current[column - 1] ?? 0) + 1,
        (previous[column] ?? 0) + 1,
        (previous[column - 1] ?? 0) + cost,
      );
    }
    for (let column = 0; column < columns; column += 1) previous[column] = current[column] ?? 0;
  }
  return previous[columns - 1] ?? 0;
}

function closeName(flagName: string, snapshot: FlagSnapshot): string | null {
  const names = Object.keys(snapshot.features).sort();
  let best: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const name of names) {
    const distance = editDistance(flagName.toLowerCase(), name.toLowerCase());
    if (distance < bestDistance) {
      best = name;
      bestDistance = distance;
    }
  }
  const threshold = Math.max(1, Math.floor(flagName.length / 3));
  return best !== null && bestDistance <= threshold ? best : null;
}

/**
 * Verified SDK semantics: only these exact SDK+method combinations read the
 * remote configuration value. Enabled-state checks, getFlag, registered
 * wrappers and unknown SDKs must never be compared against that value.
 */
const [JS_SDK, JAVA_SDK] = RESERVED_SDK_IDENTIFIERS;
const VALUE_READING_PAIRS = new Set([`${JS_SDK}|getValue`, `${JAVA_SDK}|getFeatureValue`]);

function readsRemoteValue(reference: FlagReference): boolean {
  return VALUE_READING_PAIRS.has(`${reference.sdk}|${reference.method}`);
}

/** Conservative: only clearly impossible primitive/object combinations. */
function demonstrablyIncompatible(expected: ExpectedType, value: unknown): boolean {
  const valueType = typeof value;
  switch (expected) {
    case 'boolean':
      return valueType === 'number' || valueType === 'object';
    case 'number':
      return valueType === 'boolean' || valueType === 'object';
    case 'string':
      return valueType === 'boolean' || valueType === 'number';
    case 'json':
      return valueType === 'boolean' || valueType === 'number';
    default:
      return false;
  }
}

/** Evaluate deterministic Phase 1 rules against a successfully fetched snapshot. */
export function evaluateFindings(options: EvaluateOptions): Finding[] {
  const findings: Finding[] = [];
  const environmentKey = options.snapshot.environment.key;

  for (const reference of options.references) {
    if (reference.resolution === 'dynamic' || reference.flagName === null) {
      findings.push(
        toFinding(
          reference,
          'FD006',
          'info',
          'low',
          'Flag name could not be resolved statically; no name was guessed.',
          'Use a string literal or a safe same-file constant as the flag name.',
          'ast',
          options.environment,
          options.repository ?? null,
        ),
      );
      continue;
    }

    const flagName = reference.flagName;
    const feature = options.snapshot.features[flagName];
    if (!feature) {
      const suggestionName = closeName(flagName, options.snapshot);
      findings.push(
        toFinding(
          reference,
          'FD001',
          'error',
          'high',
          `Flag '${flagName}' is referenced in code but is absent from the selected snapshot.`,
          suggestionName
            ? `Possible close name: '${suggestionName}'. Confirm before changing code.`
            : null,
          'snapshot',
          options.environment,
          options.repository ?? null,
        ),
      );
      continue;
    }

    if (feature.archived) {
      findings.push(
        toFinding(
          reference,
          'FD002',
          'error',
          'high',
          `Flag '${flagName}' is archived but is still referenced in code.`,
          'Choose an active flag or retire the code reference.',
          'snapshot',
          options.environment,
          options.repository ?? null,
        ),
      );
    }

    if (reference.expectedType !== 'unknown' && readsRemoteValue(reference)) {
      const state = feature.environments[environmentKey] ?? null;
      if (
        state &&
        state.valueAvailable &&
        state.value !== null &&
        state.value !== undefined &&
        demonstrablyIncompatible(reference.expectedType, state.value)
      ) {
        const actual = typeof state.value;
        findings.push(
          toFinding(
            reference,
            'FD004',
            'warning',
            'high',
            `Code expects ${reference.expectedType}, but ${reference.method} would read a ${actual} value.`,
            'Confirm the SDK conversion semantics or update the configured value.',
            'snapshot',
            options.environment,
            options.repository ?? null,
          ),
        );
      }
    }
  }

  return findings.sort(
    (a, b) =>
      (a.filePath ?? '').localeCompare(b.filePath ?? '') ||
      (a.line ?? 0) - (b.line ?? 0) ||
      (a.column ?? 0) - (b.column ?? 0) ||
      a.ruleId.localeCompare(b.ruleId),
  );
}
