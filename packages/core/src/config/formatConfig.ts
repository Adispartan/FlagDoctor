import { stringify } from 'yaml';
import { flagdoctorConfigSchema, type FlagdoctorConfig } from '@flagdoctor/shared-types';

/** Serialize validated, secret-free configuration to flagdoctor.yaml text. */
export function formatFlagdoctorConfig(config: FlagdoctorConfig): string {
  const parsed = flagdoctorConfigSchema.parse(config);
  return stringify(parsed, { lineWidth: 0 });
}
