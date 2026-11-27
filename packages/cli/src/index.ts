/**
 * Placeholder entry point for the future Commander + Ink CLI.
 *
 * No commands are implemented in Phase 0. The CLI will call @flagdoctor/core
 * rather than duplicating diagnostic logic.
 */
export const CLI_PHASE = 'foundation' as const;

export function describeCli(): string {
  return `@flagdoctor/cli (${CLI_PHASE})`;
}
