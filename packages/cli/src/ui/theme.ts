import type { FlagDependency, Finding, Layer } from '@flagdoctor/core';

export const SEVERITY_COLOR: Record<Finding['severity'], string> = {
  error: 'red',
  warning: 'yellow',
  info: 'cyan',
};

export const SEVERITY_ICON: Record<Finding['severity'], string> = {
  error: '✖',
  warning: '▲',
  info: '●',
};

export const STATUS_COLOR: Record<FlagDependency['status'], string> = {
  matched: 'green',
  missing: 'red',
  archived: 'yellow',
  dynamic: 'cyan',
  unknown: 'gray',
};

export const STATUS_ICON: Record<FlagDependency['status'], string> = {
  matched: '✔',
  missing: '✖',
  archived: '▲',
  dynamic: '?',
  unknown: '·',
};

export const LAYER_COLOR: Record<Layer, string> = {
  controller: 'cyan',
  service: 'green',
  repository: 'magenta',
  model: 'yellow',
  component: 'blue',
  other: 'gray',
};

export const SCAN_STATUS_COLOR = {
  completed: 'green',
  partial: 'yellow',
  failed: 'red',
} as const;

/** Terminal width used when laying out static screens. */
export function terminalColumns(stream: { columns?: number } = process.stdout): number {
  return Math.max(60, Math.min(stream.columns ?? 100, 140));
}
