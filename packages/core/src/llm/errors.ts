export type GroqErrorKind =
  | 'configuration'
  | 'authentication'
  | 'rate_limited'
  | 'timeout'
  | 'network'
  | 'invalid_response'
  | 'server';

/** Typed error for Groq analysis failures. Messages are always redacted. */
export class GroqAdapterError extends Error {
  readonly kind: GroqErrorKind;
  readonly status: number | null;

  constructor(kind: GroqErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'GroqAdapterError';
    this.kind = kind;
    this.status = status;
  }
}
