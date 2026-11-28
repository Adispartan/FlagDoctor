import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scanReportSchema, type FetchLike, type Finding } from '@flagdoctor/core';
import { runCli } from './index.js';

const fixtureRoot = fileURLToPath(new URL('../test/fixtures/e2e/', import.meta.url));
const TOKEN = 'unit-test-token';
/** Keeps tests away from any real ~/.flagdoctor login, so they never sync to a live API. */
const NO_CREDENTIALS = path.join(tmpdir(), 'flagdoctor-test-no-credentials');

interface Capture {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly out: () => string;
  readonly err: () => string;
}

function capture(): Capture {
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeFetch(options: { clean?: boolean; failStatus?: number } = {}): {
  fetchImpl: FetchLike;
  authorizations: string[];
} {
  const authorizations: string[] = [];
  const clean = options.clean === true;
  const feature = (id: number, name: string, archived = false) => ({
    id,
    name,
    type: 'STANDARD',
    is_archived: archived,
    default_enabled: true,
    project: 42,
  });
  const features = clean
    ? [
        feature(1, 'present_flag'),
        feature(2, 'missing_flag'),
        feature(3, 'archived_flag'),
        feature(4, 'font_size'),
      ]
    : [feature(1, 'present_flag'), feature(3, 'archived_flag', true), feature(4, 'font_size')];

  const state = (id: number, value: unknown) => ({
    id,
    feature: id,
    enabled: true,
    feature_state_value: value,
    environment: id === 1 ? 10 : 11,
    identity: null,
    feature_segment: null,
  });
  const devStates = [
    state(1, true),
    ...(clean ? [state(2, true), state(3, false)] : []),
    state(4, '12'),
  ];
  const prodStates = [
    state(1, true),
    ...(clean ? [state(2, true), state(3, false)] : []),
    state(4, clean ? '12' : true),
  ];

  const responses: Record<string, unknown> = {
    '/api/v1/projects/': [{ id: 42, uuid: 'uuid-1', name: 'demo', organisation: 1 }],
    '/api/v1/environments/': {
      count: 2,
      next: null,
      previous: null,
      results: [
        { id: 10, name: 'Development', api_key: 'env_key_dev', project: 42 },
        { id: 11, name: 'Production', api_key: 'env_key_prod', project: 42 },
      ],
    },
    '/api/v1/projects/42/features/': {
      count: features.length,
      next: null,
      previous: null,
      results: features,
    },
    '/api/v1/environments/env_key_dev/featurestates/': {
      count: devStates.length,
      next: null,
      previous: null,
      results: devStates,
    },
    '/api/v1/environments/env_key_prod/featurestates/': {
      count: prodStates.length,
      next: null,
      previous: null,
      results: prodStates,
    },
  };

  const fetchImpl: FetchLike = async (input, init) => {
    const header = (init?.headers as Record<string, string> | undefined)?.Authorization ?? '';
    authorizations.push(header);
    if (options.failStatus !== undefined)
      return jsonResponse({ detail: 'denied' }, options.failStatus);
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/environments/' && url.searchParams.get('project') !== '42') {
      return jsonResponse({ detail: 'Invalid or missing value for project parameter.' }, 400);
    }
    const body = responses[url.pathname];
    return body === undefined ? jsonResponse({ detail: 'Not found' }, 404) : jsonResponse(body);
  };

  return { fetchImpl, authorizations };
}

function baseDeps(captureOutput: Capture, fetchImpl: FetchLike) {
  return {
    stdout: captureOutput.stdout,
    stderr: captureOutput.stderr,
    cwd: fixtureRoot,
    env: { FLAGSMITH_TOKEN: TOKEN, FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
    fetchImpl,
    plain: true,
  };
}

describe('flagdoctor scan — offline end-to-end', () => {
  it('produces deterministic terminal findings for production and exits 1', async () => {
    const output = capture();
    const { fetchImpl, authorizations } = makeFetch();
    const code = await runCli(['scan', '--env', 'production', '--ci'], baseDeps(output, fetchImpl));

    expect(code).toBe(1);
    expect(authorizations.length).toBeGreaterThan(0);
    expect(authorizations.every((header) => header === `Api-Key ${TOKEN}`)).toBe(true);
    for (const rule of ['FD001', 'FD002', 'FD004', 'FD006']) {
      expect(output.out()).toContain(`[${rule}]`);
    }
    expect(output.out()).toContain('src/app.ts:');
    expect(output.out()).not.toContain('flagsmith.hasFeature');
    expect(output.err()).toBe('');
  });

  it('emits schema-valid JSON with the same findings as terminal output', async () => {
    const jsonOutput = capture();
    const terminalOutput = capture();
    const { fetchImpl } = makeFetch();

    const jsonCode = await runCli(
      ['scan', '--env', 'production', '--format', 'json'],
      baseDeps(jsonOutput, fetchImpl),
    );
    const terminalCode = await runCli(
      ['scan', '--env', 'production', '--ci'],
      baseDeps(terminalOutput, fetchImpl),
    );

    expect(jsonCode).toBe(1);
    expect(terminalCode).toBe(1);
    const report = scanReportSchema.parse(JSON.parse(jsonOutput.out()));
    expect(report.status).toBe('completed');
    expect(report.summary).toMatchObject({ errors: 2, warnings: 1, info: 1, total: 4 });
    expect(report.error).toBeNull();
    expect(jsonOutput.out()).not.toContain(TOKEN);
    for (const finding of report.findings) {
      expect(terminalOutput.out()).toContain(finding.id);
    }
  });

  it('uses the explicit environment mapping for development', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch();
    const code = await runCli(
      ['scan', '--env', 'development', '--format', 'json'],
      baseDeps(output, fetchImpl),
    );
    expect(code).toBe(1);
    const report = scanReportSchema.parse(JSON.parse(output.out()));
    expect(report.environment).toBe('development');
    expect(report.summary).toMatchObject({ errors: 2, warnings: 0, info: 1 });
  });

  it('returns 0 when only informational findings remain', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch({ clean: true });
    const code = await runCli(
      ['scan', '--env', 'production', '--format', 'json'],
      baseDeps(output, fetchImpl),
    );
    expect(code).toBe(0);
    const report = scanReportSchema.parse(JSON.parse(output.out()));
    expect(report.summary).toMatchObject({ errors: 0, warnings: 0, info: 1 });
    expect(report.findings.map((finding: Finding) => finding.ruleId)).toEqual(['FD006']);
  });

  it('fails safely on API errors without inventing FD001 findings', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch({ failStatus: 401 });
    const code = await runCli(
      ['scan', '--env', 'production', '--format', 'json'],
      baseDeps(output, fetchImpl),
    );
    expect(code).toBe(2);
    const report = scanReportSchema.parse(JSON.parse(output.out()));
    expect(report.status).toBe('failed');
    expect(report.findings).toEqual([]);
    expect(report.error).toMatchObject({ kind: 'authentication' });
    expect(JSON.stringify(report)).not.toContain(TOKEN);
  });

  it('marks scans with malformed sources as partial and exits 2', async () => {
    const partialRoot = fileURLToPath(new URL('../test/fixtures/partial/', import.meta.url));
    const output = capture();
    const { fetchImpl } = makeFetch({ clean: true });
    const code = await runCli(
      ['scan', '--env', 'production', '--format', 'json', '--root', partialRoot],
      baseDeps(output, fetchImpl),
    );
    expect(code).toBe(2);
    const report = scanReportSchema.parse(JSON.parse(output.out()));
    expect(report.status).toBe('partial');
    expect(report.diagnostics.some((diagnostic) => diagnostic.kind === 'parse_error')).toBe(true);
  });

  it('prints an explicit incomplete warning in terminal output', async () => {
    const partialRoot = fileURLToPath(new URL('../test/fixtures/partial/', import.meta.url));
    const output = capture();
    const { fetchImpl } = makeFetch({ clean: true });
    const code = await runCli(
      ['scan', '--env', 'production', '--ci', '--root', partialRoot],
      baseDeps(output, fetchImpl),
    );
    expect(code).toBe(2);
    expect(output.out()).toContain('status: partial');
    expect(output.out()).toContain('Scan incomplete');
  });

  it('runs in plain non-interactive mode with --ci', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch();
    const code = await runCli(['scan', '--env', 'production', '--ci'], {
      ...baseDeps(output, fetchImpl),
      plain: false,
    });
    expect(code).toBe(1);
    expect(output.out()).toContain('FlagDoctor scan');
  });
});

describe('flagdoctor graph', () => {
  it('prints a terminal dependency tree grouped by flag, file and function', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch();
    const code = await runCli(['graph', '--env', 'production'], baseDeps(output, fetchImpl));

    expect(code).toBe(0);
    expect(output.out()).toContain('Flag dependency map');
    expect(output.out()).toContain('present_flag');
    expect(output.out()).toContain('src/app.ts');
    expect(output.out()).not.toContain('flagsmith.hasFeature');
    expect(output.err()).toBe('');
  });

  it('emits schema-shaped JSON for the dependency graph', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch();
    const code = await runCli(
      ['graph', '--env', 'production', '--format', 'json'],
      baseDeps(output, fetchImpl),
    );

    expect(code).toBe(0);
    const dependencies = JSON.parse(output.out()) as Array<{ flagName: string | null }>;
    expect(dependencies.some((dependency) => dependency.flagName === 'present_flag')).toBe(true);
  });

  it('filters to a single flag with --flag', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch();
    const code = await runCli(
      ['graph', '--env', 'production', '--flag', 'present_flag', '--format', 'json'],
      baseDeps(output, fetchImpl),
    );

    expect(code).toBe(0);
    const dependencies = JSON.parse(output.out()) as Array<{ flagName: string | null }>;
    expect(dependencies).toHaveLength(1);
    expect(dependencies[0]?.flagName).toBe('present_flag');
  });
});

describe('flagdoctor analyze', () => {
  it('fails fast with a clear message when GROQ_API_KEY is missing', async () => {
    const output = capture();
    const { fetchImpl } = makeFetch();
    const code = await runCli(['analyze', '--env', 'production'], baseDeps(output, fetchImpl));

    expect(code).toBe(2);
    expect(output.err()).toContain('GROQ_API_KEY');
  });

  it('finds GROQ_API_KEY in the workspace .env file', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-groq-dotenv-'));
    try {
      await writeFile(
        path.join(dir, 'flagdoctor.yaml'),
        [
          'version: 1',
          'repository:',
          `  root: ${JSON.stringify(fixtureRoot)}`,
          'flagsmith:',
          '  baseUrl: https://api.flagsmith.com/api/v1',
          '  project: 42',
          '  environments:',
          '    production: Production',
          '',
        ].join('\n'),
        'utf8',
      );
      await writeFile(path.join(dir, '.env'), 'GROQ_API_KEY=key-from-dotenv\n', 'utf8');

      const output = capture();
      const { fetchImpl: flagsmithFetch } = makeFetch({ clean: true });
      let groqAuthorization: string | null = null;
      const fetchImpl: FetchLike = async (input, init) => {
        if (String(input).includes('api.groq.com')) {
          groqAuthorization =
            (init?.headers as Record<string, string> | undefined)?.Authorization ?? null;
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ summary: 'ok', findings: [] }) } }],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        return flagsmithFetch(input, init);
      };
      const code = await runCli(['analyze', '--env', 'production', '--format', 'json'], {
        stdout: output.stdout,
        stderr: output.stderr,
        cwd: dir,
        env: { FLAGSMITH_TOKEN: TOKEN, FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
        fetchImpl,
        plain: true,
      });

      expect(code).toBe(0);
      expect(groqAuthorization).toBe('Bearer key-from-dotenv');
      expect(output.out()).not.toContain('key-from-dotenv');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('merges Groq findings into the report, using the configured API key as a bearer token', async () => {
    const output = capture();
    const { fetchImpl: flagsmithFetch } = makeFetch({ clean: true });
    const GROQ_KEY = 'groq-secret-key';
    let groqAuthorization: string | null = null;
    const fetchImpl: FetchLike = async (input, init) => {
      const url = String(input);
      if (url.includes('api.groq.com')) {
        groqAuthorization = (init?.headers as Record<string, string> | undefined)?.Authorization ?? null;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    summary: 'present_flag looks fine.',
                    findings: [
                      {
                        flagName: 'present_flag',
                        filePath: 'src/app.ts',
                        severity: 'warning',
                        message: 'Looks suspicious.',
                        suggestion: null,
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return flagsmithFetch(input, init);
    };

    const code = await runCli(['analyze', '--env', 'production', '--format', 'json'], {
      ...baseDeps(output, fetchImpl),
      env: { FLAGSMITH_TOKEN: TOKEN, GROQ_API_KEY: GROQ_KEY, FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
    });

    expect(code).toBe(0);
    expect(groqAuthorization).toBe(`Bearer ${GROQ_KEY}`);
    const report = scanReportSchema.parse(JSON.parse(output.out()));
    expect(report.findings.some((finding) => finding.ruleId === 'FDLLM')).toBe(true);
    expect(report.analysis).toMatchObject({ provider: 'groq', model: expect.stringMatching(/^qwen\//) });
    expect(output.out()).not.toContain(GROQ_KEY);
  });

  it('redacts the Groq API key from an HTTP error message', async () => {
    const output = capture();
    const { fetchImpl: flagsmithFetch } = makeFetch({ clean: true });
    const GROQ_KEY = 'groq-secret-key';
    const fetchImpl: FetchLike = async (input, init) => {
      const url = String(input);
      if (url.includes('api.groq.com')) {
        return new Response(JSON.stringify({ error: `invalid key ${GROQ_KEY}` }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      return flagsmithFetch(input, init);
    };

    const code = await runCli(['analyze', '--env', 'production'], {
      ...baseDeps(output, fetchImpl),
      env: { FLAGSMITH_TOKEN: TOKEN, GROQ_API_KEY: GROQ_KEY, FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
    });

    expect(code).toBe(2);
    expect(output.err()).not.toContain(GROQ_KEY);
  });
});

describe('flagdoctor init', () => {
  it('writes a safe config and never stores the token', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-init-'));
    try {
      const output = capture();
      const code = await runCli(['init'], {
        stdout: output.stdout,
        stderr: output.stderr,
        cwd: dir,
        env: { FLAGSMITH_TOKEN: TOKEN, FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
      });
      expect(code).toBe(0);
      const text = await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8');
      expect(text).toContain('environments:');
      expect(text).not.toContain(TOKEN);
      expect(text).not.toContain('token');
      expect(output.out()).toContain('FLAGSMITH_TOKEN');

      const overwrite = capture();
      expect(
        await runCli(['init'], {
          stdout: overwrite.stdout,
          stderr: overwrite.stderr,
          cwd: dir,
          env: { FLAGSMITH_TOKEN: TOKEN, FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
        }),
      ).toBe(2);
      expect(overwrite.err()).toContain('already exists');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('writes a starter config non-interactively with --ci', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-init-ci-'));
    try {
      const output = capture();
      const code = await runCli(['init', '--ci'], {
        stdout: output.stdout,
        stderr: output.stderr,
        cwd: dir,
        env: { FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
      });
      expect(code).toBe(0);
      expect(await readFile(path.join(dir, 'flagdoctor.yaml'), 'utf8')).toContain('environments:');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('flagdoctor scan with a local .env file', () => {
  it('loads FLAGSMITH_TOKEN from the workspace .env', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-dotenv-'));
    try {
      await writeFile(
        path.join(dir, 'flagdoctor.yaml'),
        [
          'version: 1',
          'repository:',
          `  root: ${JSON.stringify(fixtureRoot)}`,
          'flagsmith:',
          '  baseUrl: https://api.flagsmith.com/api/v1',
          '  project: 42',
          '  environments:',
          '    production: Production',
          '',
        ].join('\n'),
        'utf8',
      );
      await writeFile(path.join(dir, '.env'), 'FLAGSMITH_TOKEN=env-file-token\n', 'utf8');

      const output = capture();
      const { fetchImpl, authorizations } = makeFetch();
      const code = await runCli(['scan', '--env', 'production', '--format', 'json'], {
        stdout: output.stdout,
        stderr: output.stderr,
        cwd: dir,
        env: { FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
        fetchImpl,
        plain: true,
      });

      expect(code).toBe(1);
      expect(authorizations).toContain('Api-Key env-file-token');
      expect(output.out()).not.toContain('env-file-token');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('flagdoctor configuration errors', () => {
  it('returns exit code 2 for missing config, token, mapping and invalid format', async () => {
    const { fetchImpl } = makeFetch();
    const missingConfig = capture();
    expect(
      await runCli(
        ['scan', '--env', 'production', '--config', 'missing.yaml'],
        baseDeps(missingConfig, fetchImpl),
      ),
    ).toBe(2);
    expect(missingConfig.err()).toContain('Unable to read configuration file');

    const missingToken = capture();
    expect(
      await runCli(['scan', '--env', 'production'], {
        ...baseDeps(missingToken, fetchImpl),
        env: { FLAGDOCTOR_CONFIG_DIR: NO_CREDENTIALS },
      }),
    ).toBe(2);
    expect(missingToken.err()).toContain('FLAGSMITH_TOKEN');

    const missingMapping = capture();
    expect(await runCli(['scan', '--env', 'staging'], baseDeps(missingMapping, fetchImpl))).toBe(2);
    expect(missingMapping.err()).toContain('environment mapping');

    const badFormat = capture();
    expect(
      await runCli(
        ['scan', '--env', 'production', '--format', 'xml'],
        baseDeps(badFormat, fetchImpl),
      ),
    ).toBe(2);
    expect(badFormat.err()).toContain('Unsupported format');
  });
});
