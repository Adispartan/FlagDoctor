import { describe, expect, it } from 'vitest';
import type { SummaryDto } from '../../services/apiClient.js';
import {
  CLI_COMMANDS,
  flagsmithStatus,
  gitProviderStatus,
  SAFE_CONFIG_TEMPLATE,
  settingsDiagnostics,
  yamlTokens,
} from './helpers.js';

const summary: SummaryDto = {
  flagsmith: {
    baseUrl: 'https://api.flagsmith.com/api/v1',
    projectRef: '42',
    status: 'active',
    environments: [{ alias: 'production', flagsmithEnvironment: 'Production' }],
  },
  oauth: [{ provider: 'github', providerAccountId: '123', revoked: false }],
  codebases: [{ id: 'c1', provider: 'github', displayName: 'acme/web' }],
  flagsmithSignupUrl: 'https://flagsmith.com/signup',
  oauthConfigured: { github: true, gitlab: false },
  ai: { configured: true, model: 'test-model' },
};

describe('settings helpers', () => {
  it('keeps the safe template free of credential fields', () => {
    expect(SAFE_CONFIG_TEMPLATE).toContain('environments:');
    expect(SAFE_CONFIG_TEMPLATE.toLowerCase()).not.toContain('token');
    expect(SAFE_CONFIG_TEMPLATE.toLowerCase()).not.toContain('apikey');
    expect(yamlTokens(SAFE_CONFIG_TEMPLATE)[0]?.kind).toBe('key');
  });

  it('uses only documented CLI commands', () => {
    expect(CLI_COMMANDS.map((item) => item.command)).toContain('npm run flagdoctor -- login');
    expect(CLI_COMMANDS.map((item) => item.command)).toContain(
      'npm run flagdoctor -- analyze --env production',
    );
    expect(CLI_COMMANDS.some((item) => item.command.includes('token'))).toBe(false);
  });

  it('derives integration statuses from real summary data', () => {
    expect(gitProviderStatus('github', summary).status).toBe('connected');
    expect(gitProviderStatus('gitlab', summary).status).toBe('not-configured');
    expect(flagsmithStatus(summary).status).toBe('connected');
    expect(flagsmithStatus({ ...summary, flagsmith: null }).status).toBe('not-connected');
  });

  it('reports configuration diagnostics without inventing a health score', () => {
    const diagnostics = settingsDiagnostics(
      { workspaceId: 'w1', projectId: 'p1', projectName: 'Demo' },
      summary,
    );
    expect(diagnostics.find((item) => item.label === 'Environment mappings')).toMatchObject({
      detail: '1 explicit alias',
      tone: 'ok',
    });
    expect(diagnostics.length).toBe(6);
  });
});
