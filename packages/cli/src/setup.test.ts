import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { parseFlagdoctorConfig, type FetchLike } from '@flagdoctor/core';
import { describe, expect, it } from 'vitest';
import {
  buildGitUrl,
  createTerminalPrompt,
  isInteractiveSetup,
  resolveDestination,
  runSetupWizard,
  type GitCommandResult,
  type SetupDependencies,
  type SetupPrompt,
} from './setup.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function scriptedPrompt(answers: readonly string[]): SetupPrompt {
  let index = 0;
  return async (_question, options) => {
    const answer = answers[index] ?? '';
    index += 1;
    return answer === '' && options?.default ? options.default : answer;
  };
}

function capture() {
  const output: string[] = [];
  const errors: string[] = [];
  return {
    stdout: (text: string) => {
      output.push(text);
    },
    stderr: (text: string) => {
      errors.push(text);
    },
    out: () => output.join(''),
    err: () => errors.join(''),
  };
}

async function makeWorkspace(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-wizard-'));
  await writeFile(path.join(dir, '.env'), '# existing\nOTHER=value\n', 'utf8');
  return dir;
}

function baseDeps(
  dir: string,
  answers: readonly string[],
  overrides: Partial<SetupDependencies> = {},
): SetupDependencies & { output: ReturnType<typeof capture> } {
  const output = capture();
  return {
    stdout: output.stdout,
    stderr: output.stderr,
    cwd: dir,
    env: {},
    prompt: scriptedPrompt(answers),
    output,
    ...overrides,
  };
}

describe('interactive setup helpers', () => {
  it('builds default GitHub/GitLab URLs and injects a PAT without logging it', () => {
    expect(buildGitUrl('', 'owner/repo', '')).toBe('https://github.com/owner/repo.git');
    expect(buildGitUrl('', 'https://github.com/owner/repo', '')).toBe(
      'https://github.com/owner/repo',
    );
    expect(buildGitUrl('https://gitlab.example.com', 'group/repo', 'pat123')).toContain(
      'oauth2:pat123@gitlab.example.com/group/repo.git',
    );
  });

  it('keeps the import destination inside the workspace', () => {
    const work = path.join(tmpdir(), 'flagdoctor-work');
    expect(resolveDestination(work, 'repos/demo', 'demo')).toBe('repos/demo');
    expect(() => resolveDestination(work, '../outside', 'demo')).toThrow('inside');
  });

  it('masks secret input and applies defaults in the terminal prompt', async () => {
    const input = new PassThrough();
    const output: string[] = [];
    const prompt = createTerminalPrompt(input, { write: (text) => output.push(text) });

    const secret = prompt('Token: ', { secret: true });
    input.write('abc');
    input.write('\r');
    await expect(secret).resolves.toBe('abc');
    expect(output.join('')).toContain('***');
    expect(output.join('')).not.toContain('abc');

    const fallback = prompt('Source [local]: ', { default: 'local' });
    input.write('\r');
    await expect(fallback).resolves.toBe('local');
  });

  it('is interactive only with a TTY and without --ci/plain', () => {
    const tty = process.stdout.isTTY;
    try {
      (process.stdout as { isTTY?: boolean }).isTTY = true;
      const input = { isTTY: true } as unknown as NodeJS.ReadableStream;
      expect(isInteractiveSetup(false, undefined)).toBe(false);
      expect(isInteractiveSetup(true, input)).toBe(false);
      expect(isInteractiveSetup(undefined, input)).toBe(true);
    } finally {
      (process.stdout as { isTTY?: boolean }).isTTY = tty;
    }
  });
});

describe('guided setup wizard', () => {
  it('writes a safe config and saves the token only to .env', async () => {
    const dir = await makeWorkspace();
    try {
      const deps = baseDeps(dir, [
        '', // local source (default)
        '', // repository root (default .)
        '', // include globs
        '', // exclude globs
        '', // Flagsmith base URL (default)
        'wizard-token', // Organisation API token
        '', // save to .env (default yes)
        'n', // skip live sync
        '42', // project
        '', // environment aliases (default)
      ]);

      expect(await runSetupWizard({}, deps)).toBe(0);

      const yamlText = await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8');
      const config = parseFlagdoctorConfig(yamlText);
      expect(config.repository.root).toBe('.');
      expect(config.flagsmith.project).toBe('42');
      expect(config.flagsmith.environments).toEqual({
        development: 'Development',
        production: 'Production',
      });
      expect(yamlText).not.toContain('wizard-token');

      const envText = await readFile(path.join(dir, '.env'), 'utf8');
      expect(envText).toContain('FLAGSMITH_TOKEN=wizard-token');
      expect(envText).toContain('OTHER=value');
      expect(deps.env.FLAGSMITH_TOKEN).toBe('wizard-token');
      expect(deps.output.err()).toBe('');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('accepts a bare environment alias and shows the resolved mapping', async () => {
    const dir = await makeWorkspace();
    try {
      const deps = baseDeps(dir, [
        '',
        '',
        '',
        '',
        '',
        'wizard-token',
        'n',
        'n',
        'my-project',
        'development', // bare alias instead of development=Development
      ]);

      expect(await runSetupWizard({}, deps)).toBe(0);
      const config = parseFlagdoctorConfig(
        await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8'),
      );
      expect(config.flagsmith.environments).toEqual({ development: 'Development' });
      expect(deps.output.out()).toContain('development -> Development');
      expect(deps.output.err()).toBe('');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('imports a GitHub repository using the default host and a PAT', async () => {
    const dir = await makeWorkspace();
    try {
      const calls: string[][] = [];
      const deps = baseDeps(
        dir,
        [
          'github',
          '', // base URL default https://github.com
          'ghp_secret', // PAT, hidden
          'owner/repo',
          '', // destination default repos/repo
          '', // include
          '', // exclude
          '', // Flagsmith base URL
          'fs-token',
          '', // save token
          'n', // skip sync
          'demo',
          '', // aliases
        ],
        {
          execGit: async (args): Promise<GitCommandResult> => {
            calls.push([...args]);
            return { stdout: '', stderr: '' };
          },
        },
      );

      expect(await runSetupWizard({}, deps)).toBe(0);
      expect(calls).toHaveLength(1);
      expect(calls[0]?.slice(0, 2)).toEqual(['clone', '--depth']);
      expect(calls[0]?.[3]).toContain('oauth2:ghp_secret@github.com/owner/repo.git');
      expect(calls[0]?.[4]).toBe('repos/repo');
      expect(deps.output.out()).not.toContain('ghp_secret');
      expect(deps.output.err()).not.toContain('ghp_secret');

      const config = parseFlagdoctorConfig(
        await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8'),
      );
      expect(config.repository.root).toBe('repos/repo');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('syncs projects and environments from Flagsmith', async () => {
    const dir = await makeWorkspace();
    try {
      const urls: string[] = [];
      const fetchImpl: FetchLike = async (input) => {
        const url = new URL(String(input));
        urls.push(url.toString());
        if (url.pathname === '/api/v1/projects/') {
          return jsonResponse([{ id: 7, uuid: 'u', name: 'Seven', organisation: 1 }]);
        }
        if (url.pathname === '/api/v1/environments/') {
          if (url.searchParams.get('project') !== '7') {
            return jsonResponse({ detail: 'Invalid or missing value for project parameter.' }, 400);
          }
          return jsonResponse({
            count: 2,
            next: null,
            previous: null,
            results: [
              { id: 1, name: 'Development', api_key: 'dev', project: 7 },
              { id: 2, name: 'Production', api_key: 'prod', project: 7 },
            ],
          });
        }
        return jsonResponse({ detail: 'Not found' }, 404);
      };
      const deps = baseDeps(
        dir,
        [
          '', // local
          '', // root
          '', // include
          '', // exclude
          '', // base URL
          '', // reuse token from env
          'n', // do not persist token
          '', // sync (default yes)
          '', // project number (default 1)
          '', // aliases (defaults from discovery)
        ],
        { fetchImpl, env: { FLAGSMITH_TOKEN: 'sync-token' } },
      );

      expect(await runSetupWizard({}, deps)).toBe(0);
      expect(urls.some((url) => url.includes('/environments/?project=7'))).toBe(true);
      const config = parseFlagdoctorConfig(
        await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8'),
      );
      expect(config.flagsmith.project).toBe('7');
      expect(config.flagsmith.environments).toEqual({
        development: 'Development',
        production: 'Production',
      });
      expect(deps.output.out()).toContain('Seven (id 7)');
      expect(deps.output.out()).not.toContain('sync-token');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('falls back to manual entry and redacts a failed sync', async () => {
    const dir = await makeWorkspace();
    try {
      const fetchImpl: FetchLike = async () => jsonResponse({ detail: 'denied' }, 401);
      const deps = baseDeps(
        dir,
        [
          '',
          '',
          '',
          '',
          '',
          'secret-token',
          'n',
          '', // try sync
          'manual-project',
          '', // aliases
        ],
        { fetchImpl },
      );

      expect(await runSetupWizard({}, deps)).toBe(0);
      const config = parseFlagdoctorConfig(
        await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8'),
      );
      expect(config.flagsmith.project).toBe('manual-project');
      expect(deps.output.err()).toContain('Flagsmith sync failed');
      expect(deps.output.err()).not.toContain('secret-token');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
