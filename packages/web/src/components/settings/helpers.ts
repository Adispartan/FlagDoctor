import { CLI_BIN, CLI_INSTALL_COMMAND, cliLoginCommand } from '../../services/cliCommands.js';
import type { SummaryDto } from '../../services/apiClient.js';
import type { ActiveProject } from '../../services/activeProject.js';
import type { Theme } from '../../theme/storage.js';

export interface CliCommand {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly command: string;
}

/** Verified against README.md and the CLI command table in packages/cli/src/index.tsx. */
export const CLI_COMMANDS: readonly CliCommand[] = [
  {
    id: 'install',
    label: 'Install',
    description: 'Install the FlagDoctor CLI from npm (Node.js 22.12 or newer).',
    command: CLI_INSTALL_COMMAND,
  },
  {
    id: 'login',
    label: 'Authenticate',
    description: 'Authorize this CLI in the browser and receive a project-scoped credential.',
    command: cliLoginCommand(),
  },
  {
    id: 'init',
    label: 'Configure',
    description: 'Prefill flagdoctor.yaml from the active project and save environment aliases.',
    command: `${CLI_BIN} init`,
  },
  {
    id: 'scan',
    label: 'Scan',
    description: 'Scan local sources; the report uploads automatically after login.',
    command: `${CLI_BIN} scan --env production`,
  },
  {
    id: 'json',
    label: 'Export report',
    description: 'Write a versioned JSON report that can be imported from New Scan.',
    command: `${CLI_BIN} scan --env production --format json`,
  },
  {
    id: 'graph',
    label: 'Dependency graph',
    description: 'Show which files, classes and functions each flag affects.',
    command: `${CLI_BIN} graph --env production`,
  },
  {
    id: 'analyze',
    label: 'AI review',
    description: 'Send findings and the dependency map for a low-confidence AI review.',
    command: `${CLI_BIN} analyze --env production`,
  },
  {
    id: 'no-sync',
    label: 'Local only',
    description: 'Run a scan without uploading it to this project.',
    command: `${CLI_BIN} scan --env production --no-sync`,
  },
];

/** Matches flagdoctorConfigSchema. No secret-looking key is included. */
export const SAFE_CONFIG_TEMPLATE = `version: 1
repository:
  root: .
  include: []
  exclude: []
flagsmith:
  baseUrl: https://api.flagsmith.com/api/v1
  project: your-project-id-or-name
  environments:
    development: Development
    production: Production`;

export type IntegrationStatus = 'connected' | 'not-connected' | 'not-configured' | 'revoked';

export interface IntegrationState {
  readonly status: IntegrationStatus;
  readonly detail: string;
}

export function gitProviderStatus(
  provider: 'github' | 'gitlab',
  summary: SummaryDto | null,
): IntegrationState {
  if (!summary) return { status: 'not-connected', detail: 'Connection status unavailable' };
  if (!summary.oauthConfigured[provider]) {
    return { status: 'not-configured', detail: `OAuth is not configured for ${provider}` };
  }
  const connection = summary.oauth.find((item) => item.provider === provider);
  if (!connection) return { status: 'not-connected', detail: 'No account connected' };
  if (connection.revoked) return { status: 'revoked', detail: 'Connection has been revoked' };
  return { status: 'connected', detail: `Connected as ${connection.providerAccountId}` };
}

export function flagsmithStatus(summary: SummaryDto | null): IntegrationState {
  if (!summary) return { status: 'not-connected', detail: 'Connection status unavailable' };
  if (!summary.flagsmith)
    return { status: 'not-connected', detail: 'No Flagsmith project connected' };
  const status = summary.flagsmith.status;
  if (status === 'revoked') return { status: 'revoked', detail: 'Connection has been revoked' };
  return {
    status: status === 'active' ? 'connected' : 'not-connected',
    detail: `Project ${summary.flagsmith.projectRef} · ${status}`,
  };
}

export interface DiagnosticItem {
  readonly label: string;
  readonly detail: string;
  readonly tone: 'ok' | 'warn' | 'neutral';
}

export function settingsDiagnostics(
  project: ActiveProject | null,
  summary: SummaryDto | null,
): DiagnosticItem[] {
  const fs = flagsmithStatus(summary);
  const mappings = summary?.flagsmith?.environments.length ?? 0;
  const codebases = summary?.codebases.length ?? 0;
  return [
    {
      label: 'Project configuration',
      detail: project ? `${project.projectName} is the active project` : 'No active project',
      tone: project ? 'ok' : 'warn',
    },
    {
      label: 'Flagsmith connection',
      detail: fs.detail,
      tone: fs.status === 'connected' ? 'ok' : fs.status === 'revoked' ? 'warn' : 'neutral',
    },
    {
      label: 'Environment mappings',
      detail:
        mappings > 0
          ? `${mappings} explicit alias${mappings === 1 ? '' : 'es'}`
          : 'No aliases configured',
      tone: mappings > 0 ? 'ok' : 'warn',
    },
    {
      label: 'Registered codebases',
      detail:
        codebases > 0
          ? `${codebases} codebase${codebases === 1 ? '' : 's'}`
          : 'No codebase registered',
      tone: codebases > 0 ? 'ok' : 'warn',
    },
    {
      label: 'Git providers',
      detail: summary
        ? `${summary.oauth.filter((item) => !item.revoked).length} connected account(s)`
        : 'Unavailable',
      tone: 'neutral',
    },
    {
      label: 'AI analysis',
      detail: summary?.ai?.configured
        ? `Enabled · ${summary.ai.model}`
        : 'Not enabled on this server',
      tone: summary?.ai?.configured ? 'ok' : 'neutral',
    },
  ];
}

export function yamlTokens(template: string): Array<{ text: string; kind: string }> {
  return template.split('\n').map((line) => {
    const trimmed = line.trimStart();
    const kind = trimmed.startsWith('#')
      ? 'comment'
      : /^[\w-]+:/.test(trimmed)
        ? 'key'
        : trimmed.startsWith('-')
          ? 'key'
          : 'value';
    return { text: line, kind };
  });
}

export function themeLabel(theme: Theme): string {
  return theme === 'dark' ? 'Dark' : 'Light';
}
