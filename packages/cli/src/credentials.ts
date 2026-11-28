import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

export interface CliCredential {
  readonly token: string;
  readonly apiUrl: string;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly obtainedAt: string;
}

export function credentialFilePath(env: NodeJS.ProcessEnv): string {
  const directory = env.FLAGDOCTOR_CONFIG_DIR ?? path.join(homedir(), '.flagdoctor');
  return path.join(directory, 'credentials.json');
}

export async function saveCliCredential(
  credential: CliCredential,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const target = credentialFilePath(env);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(credential, null, 2)}\n`, {
    mode: 0o600,
    encoding: 'utf8',
  });
}

/** The saved device-login credential, or null when the user has not run `flagdoctor login`. */
export async function readCliCredential(env: NodeJS.ProcessEnv): Promise<CliCredential | null> {
  try {
    const parsed = JSON.parse(await readFile(credentialFilePath(env), 'utf8')) as Partial<CliCredential>;
    if (typeof parsed.token !== 'string' || typeof parsed.apiUrl !== 'string') return null;
    return {
      token: parsed.token,
      apiUrl: parsed.apiUrl.replace(/\/+$/, ''),
      workspaceId: parsed.workspaceId ?? '',
      projectId: parsed.projectId ?? '',
      obtainedAt: parsed.obtainedAt ?? '',
    };
  } catch {
    return null;
  }
}

export function apiBaseUrl(env: NodeJS.ProcessEnv): string {
  return (env.FLAGDOCTOR_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
}
