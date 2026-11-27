/**
 * Placeholder entry point for the framework-independent diagnostic engine.
 *
 * Phase 0 intentionally provides no scanning, Flagsmith integration or rules.
 * Later phases add those modules here; core must not depend on Fastify, React,
 * Ink, database clients or other presentation/framework layers.
 */
export const CORE_PHASE = 'foundation' as const;

export function describeCore(): string {
  return `@flagdoctor/core (${CORE_PHASE})`;
}
