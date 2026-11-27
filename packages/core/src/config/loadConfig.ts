import { readFile } from 'node:fs/promises';
import { parse as parseYaml } from 'yaml';
import { flagdoctorConfigSchema, type FlagdoctorConfig } from '@flagdoctor/shared-types';

const SECRET_KEY_PATTERN = /(?:token|secret|password|api[_-]?key|credential)/i;

export class FlagdoctorConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FlagdoctorConfigError';
  }
}

/**
 * Parse only safe `flagdoctor.yaml` fields. Secret-looking keys are rejected
 * before schema validation, and the token is never read from this file.
 */
export function parseFlagdoctorConfig(text: string): FlagdoctorConfig {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch {
    throw new FlagdoctorConfigError('flagdoctor.yaml is not valid YAML');
  }

  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of Object.keys(raw)) {
      if (SECRET_KEY_PATTERN.test(key)) {
        throw new FlagdoctorConfigError(`flagdoctor.yaml must not contain secret field '${key}'`);
      }
    }
  }

  const result = flagdoctorConfigSchema.safeParse(raw ?? {});
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new FlagdoctorConfigError(`flagdoctor.yaml contains invalid configuration: ${fields}`);
  }
  return result.data;
}

export async function loadFlagdoctorConfig(
  filePath = 'flagdoctor.yaml',
): Promise<FlagdoctorConfig> {
  let text: string;
  try {
    text = await readFile(filePath, 'utf8');
  } catch {
    throw new FlagdoctorConfigError(`Unable to read configuration file: ${filePath}`);
  }
  return parseFlagdoctorConfig(text);
}
