import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FlagdoctorConfigError,
  loadFlagdoctorConfig,
  parseFlagdoctorConfig,
} from '@flagdoctor/core';

describe('parseFlagdoctorConfig', () => {
  it('accepts safe fields and applies defaults', () => {
    const config = parseFlagdoctorConfig(`
version: 1
repository:
  root: .
  include:
    - src/**/*.ts
flagsmith:
  baseUrl: https://flagsmith.internal.example/api/v1
  project: payments
  environment: production
`);

    expect(config.flagsmith.project).toBe('payments');
    expect(config.repository).toEqual({ root: '.', include: ['src/**/*.ts'], exclude: [] });
    expect(config.flagsmith.baseUrl).toBe('https://flagsmith.internal.example/api/v1');
  });

  it('rejects secret-looking keys without echoing their values', () => {
    for (const key of ['token', 'apiKey', 'password', 'credentials']) {
      expect(() =>
        parseFlagdoctorConfig(
          `flagsmith:\n  project: 1\n  environment: production\n${key}: top-secret-value\n`,
        ),
      ).toThrow(FlagdoctorConfigError);
      try {
        parseFlagdoctorConfig(
          `flagsmith:\n  project: 1\n  environment: production\n${key}: top-secret-value\n`,
        );
      } catch (error) {
        expect((error as Error).message).not.toContain('top-secret-value');
      }
    }
  });

  it('rejects unknown nested fields and malformed YAML', () => {
    expect(() =>
      parseFlagdoctorConfig('flagsmith:\n  project: 1\n  environment: production\n  token: nope\n'),
    ).toThrow(FlagdoctorConfigError);
    expect(() => parseFlagdoctorConfig('flagsmith: [unterminated')).toThrow(FlagdoctorConfigError);
    expect(() => parseFlagdoctorConfig('repository:\n  root: .\n')).toThrow(FlagdoctorConfigError);
  });
});

describe('loadFlagdoctorConfig', () => {
  it('loads a config file from disk', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-config-'));
    try {
      const file = path.join(dir, 'flagdoctor.yaml');
      await writeFile(file, 'flagsmith:\n  project: 42\n  environment: production\n');
      await expect(loadFlagdoctorConfig(file)).resolves.toMatchObject({
        flagsmith: { project: 42, environment: 'production' },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('reports a missing file clearly', async () => {
    await expect(loadFlagdoctorConfig('does-not-exist.yaml')).rejects.toThrow(
      /Unable to read configuration file/,
    );
  });
});
