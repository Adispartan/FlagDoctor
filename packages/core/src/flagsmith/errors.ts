import type { AdapterErrorKind } from '@flagdoctor/shared-types';

/** Typed error for Flagsmith adapter failures. Messages are always redacted. */
export class FlagsmithAdapterError extends Error {
  readonly kind: AdapterErrorKind;
  readonly status: number | null;

  constructor(kind: AdapterErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'FlagsmithAdapterError';
    this.kind = kind;
    this.status = status;
  }

  toJSON(): { kind: AdapterErrorKind; status: number | null; message: string } {
    return { kind: this.kind, status: this.status, message: this.message };
  }
}

/** Remove any secret occurrences from text that may be logged or serialized. */
export function redact(value: string, secrets: readonly string[]): string {
  let result = value;
  for (const secret of secrets) {
    if (secret.length > 0) result = result.split(secret).join('[REDACTED]');
  }
  return result;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
