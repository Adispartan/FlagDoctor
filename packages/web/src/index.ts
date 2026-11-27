/**
 * Placeholder entry point for the future React + Vite dashboard.
 *
 * No dashboard screens or graph are implemented in Phase 0. The dashboard
 * will consume @flagdoctor/core results instead of reimplementing rules.
 */
export const WEB_PHASE = 'foundation' as const;

export function describeWeb(): string {
  return `@flagdoctor/web (${WEB_PHASE})`;
}
