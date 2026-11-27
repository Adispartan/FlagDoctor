/**
 * Placeholder entry point for the future Fastify server.
 *
 * No routes, persistence or background jobs are implemented in Phase 0.
 * The server will delegate diagnostic work to @flagdoctor/core.
 */
export const API_PHASE = 'foundation' as const;

export function describeApi(): string {
  return `@flagdoctor/api (${API_PHASE})`;
}
