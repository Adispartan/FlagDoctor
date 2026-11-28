import { readFile, writeFile } from 'node:fs/promises';

const ENV_KEY_PATTERN = /^[A-Z][A-Z0-9_]*$/;
const ENV_LINE_PATTERN = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/;

function unquote(value: string): string {
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }
  const commentIndex = value.search(/\s+#/);
  return commentIndex === -1 ? value : value.slice(0, commentIndex);
}

/**
 * Load `KEY=VALUE` pairs from a local .env file without overwriting values
 * that are already present in the environment. Missing/unreadable files are
 * ignored: setup may not have created the file yet.
 */
export async function loadEnvFile(
  filePath: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  let text: string;
  try {
    text = await readFile(filePath, 'utf8');
  } catch {
    return;
  }

  for (const line of text.split(/\r?\n/)) {
    const match = ENV_LINE_PATTERN.exec(line);
    if (!match) continue;
    const key = match[1];
    const rawValue = match[2];
    if (key === undefined || rawValue === undefined || env[key]) continue;
    env[key] = unquote(rawValue);
  }
}

function serializeEnvValue(value: string): string {
  return /[\s#"']/.test(value) ? JSON.stringify(value) : value;
}

/** Create or update one variable in a local .env file, preserving other lines. */
export async function upsertEnvVar(filePath: string, key: string, value: string): Promise<void> {
  if (!ENV_KEY_PATTERN.test(key)) {
    throw new Error(`Invalid environment variable name: ${key}`);
  }
  if (value.trim() === '') {
    throw new Error(`Environment variable ${key} must not be empty`);
  }

  let text = '';
  try {
    text = await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const lines = text.split(/\r?\n/);
  const target = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`);
  const index = lines.findIndex((line) => target.test(line));
  const serialized = `${key}=${serializeEnvValue(value)}`;

  if (index >= 0) {
    lines[index] = serialized;
  } else {
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    lines.push(serialized, '');
  }

  await writeFile(filePath, lines.join('\n'), 'utf8');
}
