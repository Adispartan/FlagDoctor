#!/usr/bin/env node
import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Command, CommanderError } from 'commander';
import React from 'react';
import { render, Text } from 'ink';
import {
  errorMessage,
  loadEnvFile,
  loadFlagdoctorConfig,
  LocalProvider,
  formatJsonReport,
  formatTerminalReport,
  readTokenFromEnv,
  redact,
  runDiagnosticScan,
  type FetchLike,
  type FlagdoctorConfig,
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
