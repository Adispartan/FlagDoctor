import { spawn } from 'node:child_process';
import { access, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { OAuthBridge } from './connect.js';
import {
  DEFAULT_FLAGSMITH_BASE_URL,
  FlagsmithDiscovery,
  errorMessage,
  formatFlagdoctorConfig,
  redact,
  upsertEnvVar,
  type FetchLike,
  type FlagdoctorConfig,
} from '@flagdoctor/core';

export interface SetupPromptOptions {
  readonly secret?: boolean;
  readonly default?: string;
}

export type SetupPrompt = (question: string, options?: SetupPromptOptions) => Promise<string>;

export interface GitCommandResult {
  readonly stdout: string;
  readonly stderr: string;
}

export interface SetupDependencies {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  /** Scripted or injected prompt, primarily for tests. */
  readonly prompt?: SetupPrompt;
  readonly input?: NodeJS.ReadableStream;
  readonly fetchImpl?: FetchLike;
  readonly execGit?: (args: readonly string[], cwd: string) => Promise<GitCommandResult>;
  /** Browser-based GitHub/GitLab connection (available when logged in); replaces typing a token. */
  readonly oauth?: OAuthBridge;
}

export interface SetupOptions {
  readonly config?: string;
  readonly force?: boolean;
}

export class SetupAbortedError extends Error {
  constructor() {
    super('Setup cancelled');
    this.name = 'SetupAbortedError';
  }
}

interface OptionalTtyStream extends NodeJS.ReadableStream {
  isTTY?: boolean;
}

interface RawInputStream extends NodeJS.ReadableStream {
  isRaw?: boolean;
  setRawMode?: (mode: boolean) => void;
}

/** Line reader built on Node streams; masks secrets and needs no dependency. */
export function createTerminalPrompt(
  input: NodeJS.ReadableStream,
  output: { write(text: string): void },
): SetupPrompt {
  const stream = input as RawInputStream;
  return (question, options = {}) => {
    const label = options.default ? `${question} [${options.default}]: ` : question;
    output.write(label);

    return new Promise<string>((resolve, reject) => {
      let value = '';
      const wasRaw = stream.isRaw === true;

      const cleanup = (): void => {
        stream.off('data', onData);
        stream.setRawMode?.(wasRaw);
        stream.pause();
      };

      const onData = (chunk: Buffer | string): void => {
        const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        for (const character of text) {
          if (character === '\r' || character === '\n') {
            cleanup();
            output.write('\n');
            resolve(value.trim() === '' && options.default ? options.default : value.trim());
            return;
          }
          if (character === '\u0003' || character === '\u0004') {
            cleanup();
            output.write('\n');
            reject(new SetupAbortedError());
            return;
          }
          if (character === '\b' || character === '\u007f') {
            if (value.length > 0) {
              value = value.slice(0, -1);
              if (options.secret !== true) output.write('\b \b');
            }
            continue;
          }
          value += character;
          output.write(options.secret === true ? '*' : character);
        }
      };

      stream.on('data', onData);
      stream.setRawMode?.(true);
      stream.resume();
    });
  };
}

export function isInteractiveSetup(
  forcePlain: boolean | undefined,
  input?: OptionalTtyStream,
): boolean {
  return (
    forcePlain !== true &&
    (input?.isTTY === true || process.stdin.isTTY === true) &&
    process.stdout.isTTY === true
  );
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function parseList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function titleCase(value: string): string {
  return value
    .split(/[\s_-]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function parseMapping(value: string): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const entry of parseList(value)) {
    const separator = entry.indexOf('=');
    if (separator <= 0) {
      // Bare names are convenient: "development" maps to "Development".
      const alias = entry.trim();
      if (alias !== '') mapping[alias] = titleCase(alias);
      continue;
    }
    const alias = entry.slice(0, separator).trim();
    const target = entry.slice(separator + 1).trim();
    if (alias !== '' && target !== '') mapping[alias] = target;
  }
  return mapping;
}

function suggestedAlias(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'environment'
  );
}

export function buildGitUrl(baseUrl: string, repository: string, token: string): string {
  const base = (baseUrl.trim() || 'https://github.com').replace(/\/+$/, '');
  const raw = repository.trim().replace(/^\/+|\/+$/g, '');
  const url = /^https?:\/\//i.test(raw) ? raw : `${base}/${raw.replace(/\.git$/, '')}.git`;
  if (token.trim() === '') return url;
  const parsed = new URL(url);
  parsed.username = 'oauth2';
  parsed.password = token.trim();
  return parsed.toString();
}

export function resolveDestination(cwd: string, value: string, repoName: string): string {
  const relative = value.trim() || path.join('repos', repoName);
  const absolute = path.resolve(cwd, relative);
  const root = path.resolve(cwd);
  if (absolute === root || !absolute.startsWith(`${root}${path.sep}`)) {
    throw new Error('Destination must be a folder inside the current workspace');
  }
  return relative.split(path.sep).join('/');
}

async function defaultExecGit(
  args: readonly string[],
  cwd: string,
  secrets: readonly string[],
  extraEnv: NodeJS.ProcessEnv = {},
): Promise<GitCommandResult> {
  return new Promise<GitCommandResult>((resolve, reject) => {
    const child = spawn('git', [...args], {
      cwd,
      env: { ...process.env, ...extraEnv, GIT_TERMINAL_PROMPT: '0' },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => reject(new Error(redact(errorMessage(error), secrets))));
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const detail = stderr.trim() || stdout.trim();
        reject(new Error(redact(`git exited with code ${code ?? 'unknown'}: ${detail}`, secrets)));
      }
    });
  });
}

/**
 * Interactive first-run setup. Secrets stay in the local .env file (token)
 * or in memory (git PAT); flagdoctor.yaml is always safe to commit.
 */
export async function runSetupWizard(
  options: SetupOptions,
  deps: SetupDependencies,
): Promise<number> {
  const { stdout, stderr, cwd, env } = deps;
  const prompt =
    deps.prompt ?? (deps.input ? createTerminalPrompt(deps.input, { write: stdout }) : undefined);
  if (!prompt) {
    stderr('Interactive setup requires a terminal.\n');
    return 2;
  }

  const configPath = path.resolve(cwd, options.config ?? 'flagdoctor.yaml');
  if (options.force !== true && (await fileExists(configPath))) {
    stderr(`${path.relative(cwd, configPath)} already exists; use --force to overwrite it.\n`);
    return 2;
  }

  stdout('FlagDoctor guided setup\n=======================\n\n');

  const source = (
    await prompt('Repository source (local/github/gitlab) [local]: ', {
      default: 'local',
    })
  ).toLowerCase();
  if (!['local', 'github', 'gitlab'].includes(source)) {
    stderr(`Unsupported repository source: ${source}\n`);
    return 2;
  }

  let root = '.';
  if (source === 'local') {
    root = (await prompt('Local repository path [.]: ', { default: '.' })).trim() || '.';
    try {
      const info = await stat(path.resolve(cwd, root));
      if (!info.isDirectory()) throw new Error('not a directory');
    } catch {
      stderr(`Local repository path is not a directory: ${root}\n`);
      return 2;
    }
  } else {
    let base = source === 'github' ? 'https://github.com' : 'https://gitlab.com';
    let pat = '';
    let repository = '';
    let oauthToken = '';
    const bridge = deps.oauth;
    if (bridge) {
      // Browser OAuth: nothing secret is typed or stored; the token only lives in memory.
      const provider = source as 'github' | 'gitlab';
      try {
        await bridge.ensureConnected(provider);
        const repositories = await bridge.listRepositories(provider);
        if (repositories.length === 0) {
          stderr(`No ${source} repositories are available to this connection.\n`);
          return 2;
        }
        const shown = repositories.slice(0, 30);
        stdout(`\nYour ${source} repositories:\n`);
        shown.forEach((item, index) => stdout(`  ${index + 1}. ${item.fullName}\n`));
        if (repositories.length > shown.length) {
          stdout(`  ... and ${repositories.length - shown.length} more (type owner/name)\n`);
        }
        const choice = (
          await prompt('Select a repository number or type owner/name [1]: ', {
            default: '1',
          })
        ).trim();
        const index = /^\d+$/.test(choice) ? Number(choice) - 1 : -1;
        repository = index >= 0 ? (shown[index]?.fullName ?? '') : choice;
        if (repository === '') {
          stderr('That repository number is not in the list.\n');
          return 2;
        }
        oauthToken = await bridge.token(provider);
      } catch (error) {
        stderr(`Could not use your ${source} connection: ${redact(errorMessage(error), [])}\n`);
        return 2;
      }
    } else {
      base = await prompt(`Git ${source} base URL [${base}]: `, { default: base });
      pat = await prompt(`Git ${source} personal access token (optional, hidden): `, {
        secret: true,
      });
      repository = (await prompt('Repository (owner/repo or full URL): ')).trim();
    }
    if (repository === '') {
      stderr('A repository is required for import.\n');
      return 2;
    }
    const repoName =
      repository
        .replace(/\.git$/, '')
        .split('/')
        .filter(Boolean)
        .pop() ?? 'repository';
    const destination = resolveDestination(
      cwd,
      await prompt(`Local destination folder [repos/${repoName}]: `, {
        default: path.join('repos', repoName),
      }),
      repoName,
    );
    const gitUrl = buildGitUrl(base, repository, pat.trim());
    const secrets = [pat.trim(), oauthToken].filter((value) => value !== '');
    // The OAuth token goes through git's environment, so it is never in the URL or .git/config.
    const authEnv: NodeJS.ProcessEnv =
      oauthToken === ''
        ? {}
        : {
            GIT_CONFIG_COUNT: '1',
            GIT_CONFIG_KEY_0: `http.${new URL(gitUrl).hostname}.extraheader`,
            GIT_CONFIG_VALUE_0: `Authorization: Bearer ${oauthToken}`,
          };
    const execGit =
      deps.execGit ?? ((args, gitCwd) => defaultExecGit(args, gitCwd, secrets, authEnv));
    stdout(`Importing ${source} repository into ${destination} ...\n`);
    try {
      await execGit(['clone', '--depth', '1', gitUrl, destination], cwd);
    } catch (error) {
      stderr(`Import failed: ${redact(errorMessage(error), secrets)}\n`);
      return 2;
    }
    root = destination;
  }

  const include = parseList(await prompt('Include globs (comma-separated, optional): '));
  const exclude = parseList(await prompt('Exclude globs (comma-separated, optional): '));

  const baseUrl =
    (
      await prompt(`Flagsmith Management API base URL [${DEFAULT_FLAGSMITH_BASE_URL}]: `, {
        default: DEFAULT_FLAGSMITH_BASE_URL,
      })
    ).trim() || DEFAULT_FLAGSMITH_BASE_URL;

  let token = env.FLAGSMITH_TOKEN?.trim() ?? '';
  if (token !== '') {
    const reuse = (
      await prompt('Use the FLAGSMITH_TOKEN already in the environment? [Y/n]: ', {
        default: 'Y',
      })
    ).toLowerCase();
    if (reuse === 'n' || reuse === 'no') token = '';
  }
  if (token === '') {
    token = await prompt('Flagsmith Organisation API token (hidden): ', { secret: true });
  }
  token = token.trim();
  if (token === '') {
    stderr('A Flagsmith Organisation API token is required.\n');
    return 2;
  }

  const saveToken = (
    await prompt('Save the token to local .env (gitignored)? [Y/n]: ', { default: 'Y' })
  ).toLowerCase();
  if (saveToken !== 'n' && saveToken !== 'no') {
    try {
      await upsertEnvVar(path.join(cwd, '.env'), 'FLAGSMITH_TOKEN', token);
      env.FLAGSMITH_TOKEN = token;
      stdout('Token saved to .env only; it is never written to flagdoctor.yaml.\n');
    } catch (error) {
      stderr(`Could not update .env: ${errorMessage(error)}\n`);
      return 2;
    }
  }

  const defaultMapping = 'development=Development,production=Production';
  let project: string | number;
  let environments: Record<string, string>;
  let knownTargets: string[] = [];

  const sync = (
    await prompt('Fetch projects and environments from Flagsmith now? [Y/n]: ', { default: 'Y' })
  ).toLowerCase();
  if (sync !== 'n' && sync !== 'no') {
    try {
      const discovery = new FlagsmithDiscovery({ baseUrl, token, fetchImpl: deps.fetchImpl });
      const projects = await discovery.listProjects();
      if (projects.length === 0) throw new Error('No projects available for this token');
      stdout('\nProjects:\n');
      projects.forEach((candidate, index) => {
        stdout(`  ${index + 1}. ${candidate.name} (id ${candidate.id})\n`);
      });
      const choice = (
        await prompt('Select a project number or enter its name [1]: ', { default: '1' })
      ).trim();
      const selected =
        projects[Number(choice) - 1] ??
        projects.find((candidate) => candidate.name === choice || String(candidate.id) === choice);
      if (!selected) {
        stderr(`Unknown Flagsmith project: ${choice}\n`);
        return 2;
      }
      project = selected.id;

      const discovered = await discovery.listEnvironments(selected.id);
      if (discovered.length === 0) {
        throw new Error('No environments found for the selected project');
      }
      stdout('\nEnvironments:\n');
      discovered.forEach((environment) => {
        stdout(`  ${environment.name} (key ${environment.apiKey})\n`);
      });
      knownTargets = discovered.flatMap((environment) => [environment.name, environment.apiKey]);
      const suggested = discovered
        .map((environment) => `${suggestedAlias(environment.name)}=${environment.name}`)
        .join(', ');
      environments = parseMapping(
        await prompt(
          `Environment aliases (alias=Flagsmith name; bare names use title case) [${suggested}]: `,
          { default: suggested },
        ),
      );
    } catch (error) {
      stderr(`Flagsmith sync failed: ${redact(errorMessage(error), [token])}\n`);
      stderr('Enter the project and environments manually.\n');
      project = await prompt('Flagsmith project (id or name): ');
      environments = parseMapping(
        await prompt(
          `Environment aliases (e.g. ${defaultMapping}; bare names use title case) [${defaultMapping}]: `,
          { default: defaultMapping },
        ),
      );
    }
  } else {
    project = await prompt('Flagsmith project (id or name): ');
    environments = parseMapping(
      await prompt(
        `Environment aliases (e.g. ${defaultMapping}; bare names use title case) [${defaultMapping}]: `,
        { default: defaultMapping },
      ),
    );
  }

  const projectValue = String(project).trim();
  if (projectValue === '') {
    stderr('A Flagsmith project is required.\n');
    return 2;
  }
  if (Object.keys(environments).length === 0) {
    stderr('At least one environment alias is required (e.g. development=Development).\n');
    return 2;
  }

  for (const [alias, target] of Object.entries(environments)) {
    if (knownTargets.length > 0 && !knownTargets.includes(target)) {
      stdout(
        `Warning: '${alias}' maps to '${target}', which was not returned by Flagsmith.\n` +
          '  Use the exact environment name or client key shown above.\n',
      );
    }
  }
  stdout(
    `\nEnvironment aliases: ${Object.entries(environments)
      .map(([alias, target]) => `${alias} -> ${target}`)
      .join(', ')}\n`,
  );

  const config: FlagdoctorConfig = {
    version: 1,
    repository: { root, include, exclude },
    flagsmith: { baseUrl, project: projectValue, environments },
  };
  try {
    await writeFile(configPath, formatFlagdoctorConfig(config), 'utf8');
  } catch (error) {
    stderr(`Could not write configuration: ${errorMessage(error)}\n`);
    return 2;
  }

  stdout(`\nConfiguration written to ${path.relative(cwd, configPath)}.\n`);
  stdout(`Next: run.bat scan --env ${Object.keys(environments)[0] ?? 'development'}\n`);
  return 0;
}
