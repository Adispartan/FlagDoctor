import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadEnvFile, upsertEnvVar } from './env.js';

describe('.env helpers', () => {
  it('loads values without overwriting existing environment values', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-env-'));
    try {
      const file = path.join(dir, '.env');
      await writeFile(
        file,
        '# comment\nFLAGSMITH_TOKEN=file-token\nFLAGSMITH_BASE_URL="https://example.test/api/v1"\nOTHER=  spaced value  \n',
        'utf8',
      );
      const env: NodeJS.ProcessEnv = { FLAGSMITH_TOKEN: 'already-set' };

      await loadEnvFile(file, env);

      expect(env.FLAGSMITH_TOKEN).toBe('already-set');
      expect(env.FLAGSMITH_BASE_URL).toBe('https://example.test/api/v1');
      expect(env.OTHER).toBe('spaced value');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('ignores a missing .env file', async () => {
    const env: NodeJS.ProcessEnv = {};
    await loadEnvFile(path.join(tmpdir(), 'flagdoctor-missing-.env'), env);
    expect(env).toEqual({});
  });

  it('creates then updates one variable while preserving other lines', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-env-update-'));
    try {
      const file = path.join(dir, '.env');
      await upsertEnvVar(file, 'FLAGSMITH_TOKEN', 'first-token');
      expect(await readFile(file, 'utf8')).toContain('FLAGSMITH_TOKEN=first-token');

      await writeFile(file, '# keep\nOTHER=value\nFLAGSMITH_TOKEN=\n', 'utf8');
      await upsertEnvVar(file, 'FLAGSMITH_TOKEN', 'second-token');

      const text = await readFile(file, 'utf8');
      expect(text).toContain('# keep');
      expect(text).toContain('OTHER=value');
      expect(text).toContain('FLAGSMITH_TOKEN=second-token');
      expect(text).not.toContain('FLAGSMITH_TOKEN=\n');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects invalid keys and empty values', async () => {
    const file = path.join(tmpdir(), 'flagdoctor-invalid.env');
    await expect(upsertEnvVar(file, 'bad-key', 'value')).rejects.toThrow('Invalid environment');
    await expect(upsertEnvVar(file, 'FLAGSMITH_TOKEN', '   ')).rejects.toThrow('must not be empty');
  });
});
