#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Command, CommanderError } from 'commander';
import React from 'react';
import { render, Text } from 'ink';
import {
  buildAnalysisContext,
  errorMessage,
  formatDependencyTree,
  GroqClient,
  loadEnvFile,
  loadFlagdoctorConfig,
  LocalProvider,
  formatJsonReport,
  formatTerminalReport,
  readGroqApiKeyFromEnv,
  readTokenFromEnv,
  redact,
  runDiagnosticScan,
  type FetchLike,
  type FlagdoctorConfig,
  type ScanReport,
} from '@flagdoctor/core';
import {
  createTerminalPrompt,
  isInteractiveSetup,
  runSetupWizard,
  SetupAbortedError,
} from './setup.js';

/** Descriptor for the implemented Phase 1C CLI. */
export const CLI_PHASE = 'phase-1c' as const;

export function describeCli(): string {
  return `@flagdoctor/cli (${CLI_PHASE}: init and scan)`;
}

const INIT_YAML = `# FlagDoctor configuration (no secrets belong in this file)
version: 1
repository:
  root: .
  include: []
  exclude: []
flagsmith:
  baseUrl: https://api.flagsmith.com/api/v1
  project: your-project-id-or-name
  environments:
    development: Development
    production: Production
`;

interface CliCredential {
  readonly token: string;
  readonly apiUrl: string;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly obtainedAt: string;
}

function credentialFilePath(env: NodeJS.ProcessEnv): string {
  const directory = env.FLAGDOCTOR_CONFIG_DIR ?? path.join(homedir(), '.flagdoctor');
  return path.join(directory, 'credentials.json');
}

async function saveCliCredential(credential: CliCredential, env: NodeJS.ProcessEnv): Promise<void> {
  const target = credentialFilePath(env);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(credential, null, 2)}\n`, { mode: 0o600, encoding: 'utf8' });
}

function apiBaseUrl(env: NodeJS.ProcessEnv): string {
  return (env.FLAGDOCTOR_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
}

async function wait(milliseconds: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

/** Device/browser login. No Organisation token or provider PAT is stored locally. */
export async function runDeviceLogin(deps: CliDependencies = {}): Promise<number> {
  const stdout = deps.stdout ?? ((text) => process.stdout.write(text));
  const stderr = deps.stderr ?? ((text) => process.stderr.write(text));
  const env = deps.env ?? process.env;
  const fetchImpl: FetchLike = deps.fetchImpl ?? globalThis.fetch;
  const apiUrl = apiBaseUrl(env);

  try {
    const response = await fetchImpl(`${apiUrl}/api/v1/cli/device/authorize`, { method: 'POST' });
    if (!response.ok) throw new Error(`Device authorization failed with HTTP ${response.status}`);
    const device = (await response.json()) as {
      code: string;
      verificationUri: string;
      interval?: number;
      expiresIn?: number;
    };
    stdout(`Open ${device.verificationUri} and approve this device code:\n\n  ${device.code}\n\n`);
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', device.verificationUri], { detached: true, stdio: 'ignore' }).unref();
    }

    const deadline = Date.now() + (device.expiresIn ?? 600) * 1000;
    const interval = Math.max(1, device.interval ?? 5) * 1000;
    while (Date.now() < deadline) {
      await wait(interval);
      const poll = await fetchImpl(`${apiUrl}/api/v1/cli/device/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: device.code }),
      });
      if (poll.status === 400) throw new Error('Device code expired or was already used');
      if (!poll.ok) continue;
      const result = (await poll.json()) as {
        status: string;
        token?: string;
        workspaceId?: string | null;
        projectId?: string | null;
      };
      if (result.status === 'complete' && result.token) {
        await saveCliCredential(
          {
            token: result.token,
            apiUrl,
            workspaceId: result.workspaceId ?? '',
            projectId: result.projectId ?? '',
            obtainedAt: new Date().toISOString(),
          },
          env,
        );
        stdout('Device authorized. Credential saved outside the repository.\n');
        return 0;
      }
      stdout('Waiting for browser authorization…\n');
    }
    stderr('Device authorization timed out.\n');
    return 2;
  } catch (error) {
    stderr(`Login failed: ${errorMessage(error)}\n`);
    return 2;
  }
}

export interface CliDependencies {
  readonly stdout?: (text: string) => void;
  readonly stderr?: (text: string) => void;
  readonly env?: NodeJS.ProcessEnv;
  readonly cwd?: string;
  readonly fetchImpl?: FetchLike;
  /** Force plain output (CI and tests). */
  readonly plain?: boolean;
}

interface InitOptions {
  config?: string;
  force?: boolean;
  ci?: boolean;
}

interface ScanOptions {
  env: string;
  format?: string;
  config?: string;
  root?: string;
  ci?: boolean;
}

interface GraphOptions {
  env: string;
  flag?: string;
  format?: string;
  config?: string;
  root?: string;
}

interface AnalyzeOptions {
  env: string;
  format?: string;
  config?: string;
  root?: string;
  model?: string;
}

/** Shared non-interactive scan setup for `graph` and `analyze`. */
async function runScanForCommand(
  options: { env: string; config?: string; root?: string },
  cwd: string,
  env: NodeJS.ProcessEnv,
  fetchImpl?: FetchLike,
): Promise<ScanReport> {
  await loadEnvFile(path.resolve(cwd, '.env'), env);
  const configPath = path.resolve(cwd, options.config ?? 'flagdoctor.yaml');
  const config = await loadFlagdoctorConfig(configPath);
  const environmentKey = resolveEnvironmentKey(config, options.env);
  const token = readTokenFromEnv(env);
  const root = options.root
    ? path.resolve(cwd, options.root)
    : path.resolve(path.dirname(configPath), config.repository.root);
  const provider = new LocalProvider({
    root,
    include: config.repository.include,
    exclude: config.repository.exclude,
  });
  return runDiagnosticScan({
    provider,
    config,
    token,
    environment: options.env,
    environmentKey,
    fetchImpl,
  });
}

export function resolveEnvironmentKey(config: FlagdoctorConfig, alias: string): string {
  const mapping = config.flagsmith.environments;
  if (mapping && mapping[alias]) return mapping[alias]!;
  if (config.flagsmith.environment) return config.flagsmith.environment;
  throw new Error(`No Flagsmith environment mapping configured for '${alias}'`);
}

function renderInteractive(text: string): void {
  const instance = render(React.createElement(Text, null, text));
  instance.unmount();
}

/** Run the CLI programmatically; returns the process exit code. */
export async function runCli(argv: string[], dependencies: CliDependencies = {}): Promise<number> {
  const stdout = dependencies.stdout ?? ((text: string) => process.stdout.write(text));
  const stderr = dependencies.stderr ?? ((text: string) => process.stderr.write(text));
  const cwd = dependencies.cwd ?? process.cwd();
  const env = dependencies.env ?? process.env;
  let exitCode = 0;

  const program = new Command();
  program
    .name('flagdoctor')
    .description('Diagnose feature-flag references against a Flagsmith environment')
    .configureOutput({ writeOut: stdout, writeErr: stderr })
    .exitOverride();

  program
    .command('login')
    .description('Authorize this CLI through the browser using a device code')
    .action(async () => {
      exitCode = await runDeviceLogin(dependencies);
    });

  program
    .command('whoami')
    .description('Show the active CLI credential and connected project')
    .action(async () => {
      try {
        const credential = JSON.parse(
          await readFile(credentialFilePath(env), 'utf8'),
        ) as CliCredential;
        const fetchImpl: FetchLike = dependencies.fetchImpl ?? globalThis.fetch;
        const response = await fetchImpl(`${credential.apiUrl}/api/v1/cli/me`, {
          headers: { Authorization: `Bearer ${credential.token}` },
        });
        if (!response.ok) throw new Error(`CLI credential rejected (HTTP ${response.status})`);
        const info = (await response.json()) as {
          user?: { email?: string } | null;
          projectName?: string | null;
        };
        stdout(`${info.user?.email ?? 'unknown user'} — ${info.projectName ?? 'unknown project'}\n`);
        exitCode = 0;
      } catch (error) {
        stderr(`whoami failed: ${errorMessage(error)}. Run 'flagdoctor login' first.\n`);
        exitCode = 2;
      }
    });

  program
    .command('init')
    .description('Guided setup; with --ci, write a safe starter config without prompts')
    .option('-c, --config <path>', 'configuration file path', 'flagdoctor.yaml')
    .option('-f, --force', 'overwrite an existing configuration file')
    .option('--ci', 'write a starter config without interactive prompts')
    .action(async (options: InitOptions) => {
      const target = path.resolve(cwd, options.config ?? 'flagdoctor.yaml');
      if (!options.force) {
        try {
          await access(target);
          stderr(`${path.relative(cwd, target)} already exists; use --force to overwrite it.\n`);
          exitCode = 2;
          return;
        } catch {
          // A missing file is expected.
        }
      }

      if (isInteractiveSetup(options.ci === true ? true : dependencies.plain, process.stdin)) {
        try {
          exitCode = await runSetupWizard(options, {
            stdout,
            stderr,
            cwd,
            env,
            input: process.stdin,
            fetchImpl: dependencies.fetchImpl,
          });
        } catch (error) {
          if (error instanceof SetupAbortedError) {
            stderr('Setup cancelled.\n');
            exitCode = 2;
            return;
          }
          throw error;
        }
        return;
      }

      await writeFile(target, INIT_YAML, 'utf8');
      stdout(
        `Created ${path.relative(cwd, target)}\n` +
          'Set FLAGSMITH_TOKEN in your environment before scanning. Never put tokens in flagdoctor.yaml.\n',
      );
      exitCode = 0;
    });

  program
    .command('scan')
    .description('Scan local sources and evaluate deterministic diagnostics')
    .requiredOption('--env <name>', 'configured environment alias, e.g. production')
    .option('--format <format>', 'terminal or json', 'terminal')
    .option('-c, --config <path>', 'configuration file path', 'flagdoctor.yaml')
    .option('--root <path>', 'override the repository root')
    .option('--ci', 'plain non-interactive output')
    .action(async (options: ScanOptions) => {
      const format = options.format ?? 'terminal';
      if (format !== 'terminal' && format !== 'json') {
        stderr(`Unsupported format '${format}'. Use terminal or json.\n`);
        exitCode = 2;
        return;
      }

      await loadEnvFile(path.resolve(cwd, '.env'), env);
      const configPath = path.resolve(cwd, options.config ?? 'flagdoctor.yaml');

      if (isInteractiveSetup(options.ci === true ? true : dependencies.plain, process.stdin)) {
        let configExists = true;
        try {
          await access(configPath);
        } catch {
          configExists = false;
        }
        if (!configExists) {
          try {
            const answer = await createTerminalPrompt(process.stdin, { write: stdout })(
              `No configuration at ${path.relative(cwd, configPath)}. Run guided setup now? [Y/n]: `,
              { default: 'Y' },
            );
            if (answer.toLowerCase() !== 'n' && answer.toLowerCase() !== 'no') {
              exitCode = await runSetupWizard(
                {},
                {
                  stdout,
                  stderr,
                  cwd,
                  env,
                  input: process.stdin,
                  fetchImpl: dependencies.fetchImpl,
                },
              );
              if (exitCode !== 0) return;
            }
          } catch (error) {
            if (error instanceof SetupAbortedError) {
              stderr('Setup cancelled.\n');
              exitCode = 2;
              return;
            }
            throw error;
          }
        }
      }

      try {
        const config = await loadFlagdoctorConfig(configPath);
        const environmentKey = resolveEnvironmentKey(config, options.env);
        const token = readTokenFromEnv(env);
        const root = options.root
          ? path.resolve(cwd, options.root)
          : path.resolve(path.dirname(configPath), config.repository.root);
        const provider = new LocalProvider({
          root,
          include: config.repository.include,
          exclude: config.repository.exclude,
        });
        const report = await runDiagnosticScan({
          provider,
          config,
          token,
          environment: options.env,
          environmentKey,
          fetchImpl: dependencies.fetchImpl,
        });

        const asJson = format === 'json';
        const plain =
          dependencies.plain === true ||
          options.ci === true ||
          asJson ||
          !process.stdout.isTTY ||
          !process.stdin.isTTY;
        const text = asJson ? formatJsonReport(report) : formatTerminalReport(report);
        if (plain) stdout(`${text}\n`);
        else renderInteractive(text);

        exitCode = report.status !== 'completed' ? 2 : report.summary.errors > 0 ? 1 : 0;
      } catch (error) {
        stderr(`FlagDoctor: ${redact(errorMessage(error), [env.FLAGSMITH_TOKEN ?? ''])}\n`);
        exitCode = 2;
      }
    });

  program
    .command('graph')
    .description('Show which files, classes and functions each flag affects')
    .requiredOption('--env <name>', 'configured environment alias, e.g. production')
    .option('--flag <name>', 'show only this flag')
    .option('--format <format>', 'terminal or json', 'terminal')
    .option('-c, --config <path>', 'configuration file path', 'flagdoctor.yaml')
    .option('--root <path>', 'override the repository root')
    .action(async (options: GraphOptions) => {
      const format = options.format ?? 'terminal';
      if (format !== 'terminal' && format !== 'json') {
        stderr(`Unsupported format '${format}'. Use terminal or json.\n`);
        exitCode = 2;
        return;
      }

      try {
        const report = await runScanForCommand(options, cwd, env, dependencies.fetchImpl);
        const dependenciesGraph = options.flag
          ? report.dependencies.filter((dependency) => dependency.flagName === options.flag)
          : report.dependencies;
        const text =
          format === 'json'
            ? JSON.stringify(dependenciesGraph, null, 2)
            : formatDependencyTree(dependenciesGraph);
        stdout(`${text}\n`);
        exitCode = report.status === 'failed' ? 2 : 0;
      } catch (error) {
        stderr(`FlagDoctor: ${redact(errorMessage(error), [env.FLAGSMITH_TOKEN ?? ''])}\n`);
        exitCode = 2;
      }
    });

  program
    .command('analyze')
    .description('Ask an LLM (Groq) to review the dependency map and findings for misconfigurations')
    .requiredOption('--env <name>', 'configured environment alias, e.g. production')
    .option('--format <format>', 'terminal or json', 'terminal')
    .option('-c, --config <path>', 'configuration file path', 'flagdoctor.yaml')
    .option('--root <path>', 'override the repository root')
    .option('--model <name>', 'Groq model to use')
    .action(async (options: AnalyzeOptions) => {
      const format = options.format ?? 'terminal';
      if (format !== 'terminal' && format !== 'json') {
        stderr(`Unsupported format '${format}'. Use terminal or json.\n`);
        exitCode = 2;
        return;
      }

      try {
        const apiKey = readGroqApiKeyFromEnv(env);
        const report = await runScanForCommand(options, cwd, env, dependencies.fetchImpl);
        const context = buildAnalysisContext(report);
        const client = new GroqClient({
          apiKey,
          model: options.model ?? env.GROQ_MODEL,
          fetchImpl: dependencies.fetchImpl,
        });
        const analysis = await client.analyze(context);

        const findings = [...report.findings, ...analysis.findings];
        const enriched: ScanReport = {
          ...report,
          findings,
          summary: {
            ...report.summary,
            errors: findings.filter((finding) => finding.severity === 'error').length,
            warnings: findings.filter((finding) => finding.severity === 'warning').length,
            info: findings.filter((finding) => finding.severity === 'info').length,
            total: findings.length,
          },
        };

        const text =
          format === 'json'
            ? formatJsonReport(enriched)
            : `AI summary (${analysis.model}): ${analysis.summary || 'no summary returned'}\n\n${formatTerminalReport(enriched)}`;
        stdout(`${text}\n`);
        exitCode = enriched.status !== 'completed' ? 2 : enriched.summary.errors > 0 ? 1 : 0;
      } catch (error) {
        stderr(`FlagDoctor: ${redact(errorMessage(error), [env.FLAGSMITH_TOKEN ?? '', env.GROQ_API_KEY ?? ''])}\n`);
        exitCode = 2;
      }
    });

  try {
    await program.parseAsync(argv, { from: 'user' });
    return exitCode;
  } catch (error) {
    if (error instanceof CommanderError) {
      if (error.code.startsWith('commander.help') || error.code === 'commander.version') return 0;
      stderr(`${error.message}\n`);
      return 2;
    }
    stderr(`FlagDoctor: ${redact(errorMessage(error), [env.FLAGSMITH_TOKEN ?? ''])}\n`);
    return 2;
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
