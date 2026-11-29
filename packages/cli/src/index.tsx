#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Command, CommanderError } from 'commander';
import {
  analyzeReport,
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
import { createOAuthBridge, describeConnectError, type GitProvider } from './connect.js';
import { apiBaseUrl, readCliCredential, saveCliCredential } from './credentials.js';
import {
  createTerminalPrompt,
  isInteractiveSetup,
  runSetupWizard,
  SetupAbortedError,
} from './setup.js';
import {
  fetchProjectConfig,
  pushProjectConfig,
  syncReport,
  type ProjectConfig,
  type SyncKind,
} from './sync.js';
import type { SyncState } from './ui/components.js';
import { SyncNote } from './ui/components.js';
import { DependencyTreeView } from './ui/DependencyTreeView.js';
import { liveScreen, present, withSpinner, type UiOutput } from './ui/render.js';
import { ScanReportView } from './ui/ScanReportView.js';
import { showSplash } from './ui/showSplash.js';
import { InitView, LoginView, WhoamiView, type LoginPhase } from './ui/screens.js';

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

/** Starter config, prefilled from the Flagsmith project saved in the user's FlagDoctor account. */
function buildInitYaml(project: ProjectConfig | null): string {
  if (!project?.flagsmith) return INIT_YAML;
  const environments = Object.entries(project.environments);
  const lines = environments.length
    ? environments.map(([alias, name]) => `    ${alias}: ${name}`)
    : ['    development: Development', '    production: Production'];
  return `# FlagDoctor configuration (no secrets belong in this file)
# Prefilled from your FlagDoctor project${project.projectName ? ` “${project.projectName}”` : ''}.
version: 1
repository:
  root: .
  include: []
  exclude: []
flagsmith:
  baseUrl: ${project.flagsmith.baseUrl}
  project: ${project.flagsmith.projectRef}
  environments:
${lines.join('\n')}
`;
}

function cliVersion(): string {
  try {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return typeof manifest.version === 'string' ? manifest.version : 'dev';
  } catch {
    return 'dev';
  }
}

async function wait(milliseconds: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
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

/** Ink is only for people at a terminal; CI, pipes and tests get stable plain text. */
function uiFor(
  deps: CliDependencies,
  stdout: (text: string) => void,
  plainRequested = false,
): UiOutput {
  return {
    stdout,
    interactive:
      deps.plain !== true &&
      !plainRequested &&
      Boolean(process.stdout.isTTY) &&
      Boolean(process.stdin.isTTY),
  };
}

/** Device/browser login. No Organisation token or provider PAT is stored locally. */
export async function runDeviceLogin(deps: CliDependencies = {}): Promise<number> {
  const stdout = deps.stdout ?? ((text) => process.stdout.write(text));
  const stderr = deps.stderr ?? ((text) => process.stderr.write(text));
  const env = deps.env ?? process.env;
  const fetchImpl: FetchLike = deps.fetchImpl ?? globalThis.fetch;
  const apiUrl = apiBaseUrl(env);
  const output = uiFor(deps, stdout);
  const screen = liveScreen(<LoginView phase={{ kind: 'starting' }} />, output);
  const finish = (phase: LoginPhase): void => {
    if (output.interactive) screen.close(<LoginView phase={phase} />);
    else if (phase.kind === 'done')
      stdout('Device authorized. Credential saved outside the repository.\n');
  };

  try {
    const response = await fetchImpl(`${apiUrl}/api/v1/cli/device/authorize`, { method: 'POST' });
    if (!response.ok) throw new Error(`Device authorization failed with HTTP ${response.status}`);
    const device = (await response.json()) as {
      code: string;
      verificationUri: string;
      verificationUriComplete?: string;
      interval?: number;
      expiresIn?: number;
    };
    if (output.interactive) {
      screen.update(
        <LoginView phase={{ kind: 'waiting', code: device.code, url: device.verificationUri }} />,
      );
    } else {
      stdout(
        `Open ${device.verificationUri} and approve this device code:\n\n  ${device.code}\n\n`,
      );
    }
    if (process.platform === 'win32' && deps.plain !== true) {
      // The complete URL carries the code, so the browser page is pre-filled.
      const target = device.verificationUriComplete ?? device.verificationUri;
      spawn('cmd', ['/c', 'start', '', target], { detached: true, stdio: 'ignore' }).unref();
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
        finish({ kind: 'done', apiUrl });
        return 0;
      }
      if (!output.interactive) stdout('Waiting for browser authorization…\n');
    }
    finish({ kind: 'error', message: 'Device authorization timed out.' });
    if (!output.interactive) stderr('Device authorization timed out.\n');
    return 2;
  } catch (error) {
    const message = errorMessage(error);
    finish({ kind: 'error', message });
    if (!output.interactive) stderr(`Login failed: ${message}\n`);
    return 2;
  }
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
  sync?: boolean;
}

interface GraphOptions {
  env: string;
  flag?: string;
  format?: string;
  config?: string;
  root?: string;
  sync?: boolean;
}

interface AnalyzeOptions {
  env: string;
  format?: string;
  config?: string;
  root?: string;
  model?: string;
  sync?: boolean;
}

/** Shared non-interactive scan setup for `scan`, `graph` and `analyze`. */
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

/** Run the CLI programmatically; returns the process exit code. */
export async function runCli(argv: string[], dependencies: CliDependencies = {}): Promise<number> {
  const stdout = dependencies.stdout ?? ((text: string) => process.stdout.write(text));
  const stderr = dependencies.stderr ?? ((text: string) => process.stderr.write(text));
  const cwd = dependencies.cwd ?? process.cwd();
  const env = dependencies.env ?? process.env;
  let exitCode = 0;

  /** Uploads a finished report, shows the outcome, and never changes the exit code. */
  const syncAndReport = async (
    kind: SyncKind,
    report: ScanReport,
    options: { sync?: boolean },
    output: UiOutput,
  ): Promise<void> => {
    const state = await withSpinner(
      'Syncing report to FlagDoctor…',
      () =>
        syncReport(kind, report, { env, fetchImpl: dependencies.fetchImpl, enabled: options.sync }),
      output,
    );
    reportSync(state, output);
  };

  const reportSync = (state: SyncState, output: UiOutput): void => {
    if (output.interactive) {
      present(<SyncNote state={state} />, output);
    } else if (state.kind === 'synced') {
      stderr(`Synced to FlagDoctor (${state.scanId}).\n`);
    } else if (state.kind === 'failed') {
      stderr(`Not synced: ${state.reason}\n`);
    }
  };

  /** Animated welcome screen; only shown to a person at an interactive terminal. */
  const splash = async (commands = false, plainRequested = false): Promise<boolean> => {
    const credential = await readCliCredential(env);
    return showSplash(
      {
        version: cliVersion(),
        cwd,
        apiUrl: credential?.apiUrl ?? apiBaseUrl(env),
        loggedIn: credential !== null,
        commands,
      },
      uiFor(dependencies, stdout, plainRequested),
      env,
    );
  };

  const program = new Command();
  program
    .name('flagdoctor')
    .description('Diagnose feature-flag references against a Flagsmith environment')
    .configureOutput({ writeOut: stdout, writeErr: stderr })
    .exitOverride();

  program
    .command('login')
    .description('Authorize this CLI through the browser using a device code')
    .option('--api-url <url>', 'FlagDoctor server to sign in to (default: FLAGDOCTOR_API_URL)')
    .action(async (options: { apiUrl?: string }) => {
      await splash();
      const target = options.apiUrl?.trim();
      exitCode = await runDeviceLogin(
        target
          ? {
              ...dependencies,
              env: { ...(dependencies.env ?? process.env), FLAGDOCTOR_API_URL: target },
            }
          : dependencies,
      );
    });

  program
    .command('whoami')
    .description('Show the active CLI credential and connected project')
    .action(async () => {
      try {
        const credential = await readCliCredential(env);
        if (!credential) throw new Error('not logged in');
        const fetchImpl: FetchLike = dependencies.fetchImpl ?? globalThis.fetch;
        const response = await fetchImpl(`${credential.apiUrl}/api/v1/cli/me`, {
          headers: { Authorization: `Bearer ${credential.token}` },
        });
        if (!response.ok) throw new Error(`CLI credential rejected (HTTP ${response.status})`);
        const info = (await response.json()) as {
          user?: { email?: string } | null;
          projectName?: string | null;
          flagsmith?: { connected?: boolean };
          codebases?: unknown[];
        };
        const output = uiFor(dependencies, stdout);
        if (output.interactive) {
          present(
            <WhoamiView
              email={info.user?.email ?? 'unknown user'}
              project={info.projectName ?? 'unknown project'}
              apiUrl={credential.apiUrl}
              flagsmith={info.flagsmith?.connected === true}
              codebases={info.codebases?.length ?? 0}
            />,
            output,
          );
        } else {
          stdout(
            `${info.user?.email ?? 'unknown user'} — ${info.projectName ?? 'unknown project'}\n`,
          );
        }
        exitCode = 0;
      } catch (error) {
        stderr(`whoami failed: ${errorMessage(error)}. Run 'flagdoctor login' first.\n`);
        exitCode = 2;
      }
    });

  /** GitHub/GitLab through the browser, only when this CLI is logged in. */
  const loggedInBridge = async () =>
    (await readCliCredential(env))
      ? createOAuthBridge({ env, fetchImpl: dependencies.fetchImpl, stdout })
      : undefined;

  program
    .command('connect <provider>')
    .description('Connect GitHub or GitLab to your project in the browser (no tokens to paste)')
    .action(async (provider: string) => {
      if (provider !== 'github' && provider !== 'gitlab') {
        stderr("Provider must be 'github' or 'gitlab'.\n");
        exitCode = 2;
        return;
      }
      const bridge = await loggedInBridge();
      if (!bridge) {
        stderr("Not logged in. Run 'flagdoctor login' first.\n");
        exitCode = 2;
        return;
      }
      try {
        await bridge.ensureConnected(provider as GitProvider);
        exitCode = 0;
      } catch (error) {
        stderr(`Connect failed: ${await describeConnectError(error, env)}\n`);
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

      /** Saves the environment aliases this config defines to the logged-in project. */
      const finishInit = async (fromProject: string | null): Promise<void> => {
        const output = uiFor(dependencies, stdout, options.ci === true);
        let environments: Record<string, string> = {};
        try {
          const config = await loadFlagdoctorConfig(target);
          environments = config.flagsmith.environments ?? {};
          if (config.flagsmith.environment && Object.keys(environments).length === 0) {
            environments = { default: config.flagsmith.environment };
          }
        } catch {
          // A config that is not loadable yet (placeholders) is still a valid starter.
        }
        const sync = await pushProjectConfig(
          { environments },
          { env, fetchImpl: dependencies.fetchImpl },
        );
        if (output.interactive) {
          present(
            <InitView
              configPath={path.relative(cwd, target)}
              fromProject={fromProject}
              environments={Object.keys(environments)}
              sync={sync}
            />,
            output,
          );
        } else {
          stdout(
            `Created ${path.relative(cwd, target)}\n` +
              'Set FLAGSMITH_TOKEN in your environment before scanning. Never put tokens in flagdoctor.yaml.\n',
          );
          reportSync(sync, output);
        }
      };

      if (isInteractiveSetup(options.ci === true ? true : dependencies.plain, process.stdin)) {
        await splash();
        try {
          exitCode = await runSetupWizard(options, {
            stdout,
            stderr,
            cwd,
            env,
            input: process.stdin,
            fetchImpl: dependencies.fetchImpl,
            oauth: await loggedInBridge(),
          });
          if (exitCode === 0) await finishInit(null);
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

      const project = await fetchProjectConfig({ env, fetchImpl: dependencies.fetchImpl });
      await writeFile(target, buildInitYaml(project), 'utf8');
      await finishInit(project?.flagsmith ? (project.projectName ?? 'project') : null);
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
    .option('--no-sync', 'do not upload the report to FlagDoctor')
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
                  oauth: await loggedInBridge(),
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
        const asJson = format === 'json';
        const output = uiFor(dependencies, stdout, options.ci === true || asJson);
        const report = await withSpinner(
          `Scanning and comparing with Flagsmith (${options.env})…`,
          () => runScanForCommand(options, cwd, env, dependencies.fetchImpl),
          output,
        );

        if (asJson) stdout(`${formatJsonReport(report)}\n`);
        else if (output.interactive) present(<ScanReportView report={report} />, output);
        else stdout(`${formatTerminalReport(report)}\n`);

        await syncAndReport('scan', report, options, output);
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
    .option('--no-sync', 'do not upload the report to FlagDoctor')
    .action(async (options: GraphOptions) => {
      const format = options.format ?? 'terminal';
      if (format !== 'terminal' && format !== 'json') {
        stderr(`Unsupported format '${format}'. Use terminal or json.\n`);
        exitCode = 2;
        return;
      }

      try {
        const output = uiFor(dependencies, stdout, format === 'json');
        const report = await withSpinner(
          `Building the flag dependency map (${options.env})…`,
          () => runScanForCommand(options, cwd, env, dependencies.fetchImpl),
          output,
        );
        const dependenciesGraph = options.flag
          ? report.dependencies.filter((dependency) => dependency.flagName === options.flag)
          : report.dependencies;
        if (format === 'json') stdout(`${JSON.stringify(dependenciesGraph, null, 2)}\n`);
        else if (output.interactive) {
          present(
            <DependencyTreeView dependencies={dependenciesGraph} environment={options.env} />,
            output,
          );
        } else stdout(`${formatDependencyTree(dependenciesGraph)}\n`);

        // The full report is synced even when the view is filtered to one flag.
        await syncAndReport('graph', report, options, output);
        exitCode = report.status === 'failed' ? 2 : 0;
      } catch (error) {
        stderr(`FlagDoctor: ${redact(errorMessage(error), [env.FLAGSMITH_TOKEN ?? ''])}\n`);
        exitCode = 2;
      }
    });

  program
    .command('analyze')
    .description(
      'Ask an LLM (Groq) to review the dependency map and findings for misconfigurations',
    )
    .requiredOption('--env <name>', 'configured environment alias, e.g. production')
    .option('--format <format>', 'terminal or json', 'terminal')
    .option('-c, --config <path>', 'configuration file path', 'flagdoctor.yaml')
    .option('--root <path>', 'override the repository root')
    .option('--model <name>', 'Groq model to use')
    .option('--no-sync', 'do not upload the report to FlagDoctor')
    .action(async (options: AnalyzeOptions) => {
      const format = options.format ?? 'terminal';
      if (format !== 'terminal' && format !== 'json') {
        stderr(`Unsupported format '${format}'. Use terminal or json.\n`);
        exitCode = 2;
        return;
      }

      try {
        const output = uiFor(dependencies, stdout, format === 'json');
        // The key usually lives in .env; load it before looking for it.
        await loadEnvFile(path.resolve(cwd, '.env'), env);
        const apiKey = readGroqApiKeyFromEnv(env);
        const report = await withSpinner(
          `Scanning (${options.env})…`,
          () => runScanForCommand(options, cwd, env, dependencies.fetchImpl),
          output,
        );
        const client = new GroqClient({
          apiKey,
          model: options.model ?? env.GROQ_MODEL?.trim() ?? undefined,
          fetchImpl: dependencies.fetchImpl,
        });
        const analysis = await withSpinner(
          'Sending the scan and dependency map to the AI model…',
          () => analyzeReport(report, client),
          output,
        );
        const enriched = analysis.report;

        if (format === 'json') stdout(`${formatJsonReport(enriched)}\n`);
        else if (output.interactive) {
          present(
            <ScanReportView
              report={enriched}
              aiSummary={{ model: analysis.model, text: analysis.summary }}
            />,
            output,
          );
        } else {
          stdout(
            `AI summary (${analysis.model}): ${analysis.summary || 'no summary returned'}\n\n${formatTerminalReport(enriched)}\n`,
          );
        }

        await syncAndReport('analyze', enriched, options, output);
        exitCode = enriched.status !== 'completed' ? 2 : enriched.summary.errors > 0 ? 1 : 0;
      } catch (error) {
        stderr(
          `FlagDoctor: ${redact(errorMessage(error), [env.FLAGSMITH_TOKEN ?? '', env.GROQ_API_KEY ?? ''])}\n`,
        );
        exitCode = 2;
      }
    });

  // Bare `flagdoctor` in a terminal is the landing screen; elsewhere it prints help as before.
  if (argv.length === 0 && (await splash(true))) return 0;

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

/** True when this file is the process entry point, also when launched through a symlink (nvm, npm bin shims). */
function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

const invokedDirectly = isEntryPoint();
if (invokedDirectly) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
