import { z } from 'zod';

/** Severity of a diagnostic finding. */
export const severitySchema = z.enum(['error', 'warning', 'info']);
export type Severity = z.infer<typeof severitySchema>;

/** Confidence in the evidence behind a diagnostic finding. */
export const confidenceSchema = z.enum(['high', 'medium', 'low']);
export type Confidence = z.infer<typeof confidenceSchema>;

/** Expected feature value type observed in source code. */
export const expectedTypeSchema = z.enum(['boolean', 'number', 'string', 'json', 'unknown']);
export type ExpectedType = z.infer<typeof expectedTypeSchema>;

/** How the name of a flag reference was resolved. */
export const referenceResolutionSchema = z.enum(['literal', 'constant', 'dynamic', 'llm']);
export type ReferenceResolution = z.infer<typeof referenceResolutionSchema>;

/** Origin of a diagnostic finding. */
export const findingOriginSchema = z.enum(['ast', 'llm', 'snapshot']);
export type FindingOrigin = z.infer<typeof findingOriginSchema>;

/**
 * Canonical static reference to a Flagsmith feature.
 * `line` and `column` are 1-based; the position points at the name argument.
 */
export const flagReferenceSchema = z.object({
  flagName: z.string().nullable(),
  resolution: referenceResolutionSchema,
  expectedType: expectedTypeSchema,
  repository: z.string().nullable(),
  filePath: z.string().min(1),
  line: z.number().int().positive(),
  column: z.number().int().positive(),
  sdk: z.string().min(1),
  method: z.string().min(1),
  snippet: z.string(),
  commit: z.string().nullable(),
});
export type FlagReference = z.infer<typeof flagReferenceSchema>;

/** Built-in SDK identities whose method semantics are reserved for core rules. */
export const RESERVED_SDK_IDENTIFIERS = ['flagsmith-js-client', 'flagsmith-java-client'] as const;

/** Explicitly registered wrapper call used by the scanner (no LLM resolution). */
export const wrapperDefinitionSchema = z
  .object({
    name: z.string().min(1),
    argumentIndex: z.number().int().nonnegative(),
    expectedType: expectedTypeSchema,
    sdk: z.string().min(1).default('registered-wrapper'),
  })
  .strict()
  .refine((wrapper) => !(RESERVED_SDK_IDENTIFIERS as readonly string[]).includes(wrapper.sdk), {
    message: 'registered wrappers may not use a reserved built-in SDK identity',
  });
export type WrapperDefinition = z.infer<typeof wrapperDefinitionSchema>;
export type WrapperDefinitionInput = z.input<typeof wrapperDefinitionSchema>;

/** Default hosted Flagsmith Management API prefix (API routes live under /api/v1). */
export const DEFAULT_FLAGSMITH_BASE_URL = 'https://api.flagsmith.com/api/v1';

/** Feature type as reported by the Flagsmith Management API. */
export const featureTypeSchema = z.enum(['STANDARD', 'MULTIVARIATE', 'unknown']);
export type FeatureType = z.infer<typeof featureTypeSchema>;

/** Options accepted by a source provider; defaults are applied by the provider. */
export const sourceProviderOptionsSchema = z
  .object({
    root: z.string().min(1).optional(),
    include: z.array(z.string().min(1)).default([]),
    exclude: z.array(z.string().min(1)).default([]),
    maxFiles: z.number().int().positive().default(2000),
    maxFileBytes: z.number().int().positive().default(2_000_000),
    respectGitignore: z.boolean().default(true),
  })
  .strict();
export type SourceProviderOptions = z.input<typeof sourceProviderOptionsSchema>;
export type ResolvedSourceProviderOptions = z.infer<typeof sourceProviderOptionsSchema>;

/** Stable metadata for one source file, with a POSIX-style relative path. */
export const sourceFileSchema = z.object({
  relativePath: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  extension: z.string(),
  modifiedAt: z.string().nullable(),
});
export type SourceFile = z.infer<typeof sourceFileSchema>;

/** Flagsmith connection settings. The secret token is never part of this schema. */
export const flagsmithConfigSchema = z
  .object({
    baseUrl: z.string().min(1).default(DEFAULT_FLAGSMITH_BASE_URL),
    project: z.union([z.string().min(1), z.number().int().positive()]),
    environment: z.string().min(1),
    timeoutMs: z.number().int().positive().default(10_000),
    maxRetries: z.number().int().min(0).max(5).default(2),
    retryDelayMs: z.number().int().nonnegative().default(250),
  })
  .strict();
export type FlagsmithConfig = z.infer<typeof flagsmithConfigSchema>;
export type FlagsmithConfigInput = z.input<typeof flagsmithConfigSchema>;

/** Redacted, typed error information returned by the Flagsmith adapter. */
export const adapterErrorKindSchema = z.enum([
  'configuration',
  'authentication',
  'authorization',
  'not_found',
  'rate_limited',
  'timeout',
  'network',
  'invalid_response',
  'server',
]);
export type AdapterErrorKind = z.infer<typeof adapterErrorKindSchema>;

export const adapterErrorSchema = z.object({
  kind: adapterErrorKindSchema,
  status: z.number().int().nullable(),
  message: z.string(),
});
export type AdapterError = z.infer<typeof adapterErrorSchema>;

/** Environment-default state for one feature. valueAvailable=false means unknown. */
export const featureEnvironmentStateSchema = z.object({
  environmentId: z.number().int().nullable(),
  enabled: z.boolean(),
  value: z.unknown().optional(),
  valueAvailable: z.boolean(),
});
export type FeatureEnvironmentState = z.infer<typeof featureEnvironmentStateSchema>;

/** A normalized feature; environments are keyed by client-side environment key. */
export const normalizedFeatureSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: featureTypeSchema,
  archived: z.boolean(),
  defaultEnabled: z.boolean().nullable(),
  environments: z.record(z.string(), featureEnvironmentStateSchema.nullable()),
});
export type NormalizedFeature = z.infer<typeof normalizedFeatureSchema>;

/** Read-only snapshot of a selected Flagsmith project/environment. */
export const flagSnapshotSchema = z.object({
  project: z.object({
    id: z.number().int(),
    name: z.string(),
    uuid: z.string().nullable(),
  }),
  environment: z.object({
    id: z.number().int(),
    key: z.string(),
    name: z.string(),
  }),
  fetchedAt: z.string(),
  features: z.record(z.string(), normalizedFeatureSchema),
});
export type FlagSnapshot = z.infer<typeof flagSnapshotSchema>;

/** Deterministic Phase 1 rules. */
export const ruleIdSchema = z.enum(['FD001', 'FD002', 'FD004', 'FD006']);
export type RuleId = z.infer<typeof ruleIdSchema>;

/** Canonical finding consumed by both terminal and JSON reporters. */
export const findingSchema = z.object({
  id: z.string().min(1),
  ruleId: ruleIdSchema,
  severity: severitySchema,
  confidence: confidenceSchema,
  flagName: z.string().nullable(),
  environment: z.string(),
  repository: z.string().nullable(),
  filePath: z.string().nullable(),
  line: z.number().int().positive().nullable(),
  column: z.number().int().positive().nullable(),
  message: z.string(),
  suggestion: z.string().nullable(),
  origin: findingOriginSchema,
});
export type Finding = z.infer<typeof findingSchema>;

export const scanDiagnosticSchema = z.object({
  filePath: z.string(),
  line: z.number().int().positive(),
  column: z.number().int().positive(),
  kind: z.enum(['parse_error', 'read_error', 'unsupported_language']),
  message: z.string(),
});
export type ScanDiagnostic = z.infer<typeof scanDiagnosticSchema>;

/** Versioned, stable JSON output suitable for CI. */
export const scanReportSchema = z.object({
  schemaVersion: z.literal(1),
  status: z.enum(['completed', 'partial', 'failed']),
  project: z.object({ id: z.number().int(), name: z.string() }).nullable(),
  environment: z.string(),
  fetchedAt: z.string().nullable(),
  repository: z.string().nullable(),
  commit: z.string().nullable(),
  summary: z.object({
    errors: z.number().int().nonnegative(),
    warnings: z.number().int().nonnegative(),
    info: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
    scannedFiles: z.number().int().nonnegative(),
    skippedFiles: z.number().int().nonnegative(),
  }),
  findings: z.array(findingSchema),
  diagnostics: z.array(scanDiagnosticSchema),
  error: z.object({ kind: adapterErrorKindSchema, message: z.string() }).nullable(),
});
export type ScanReport = z.infer<typeof scanReportSchema>;

/**
 * Safe `flagdoctor.yaml` fields. Unknown keys are rejected so secrets such as
 * `token`, `apiKey` or `password` can never be accepted from a config file.
 */
export const flagdoctorConfigSchema = z
  .object({
    version: z.literal(1).optional(),
    repository: z
      .object({
        root: z.string().min(1).default('.'),
        include: z.array(z.string().min(1)).default([]),
        exclude: z.array(z.string().min(1)).default([]),
      })
      .strict()
      .default({ root: '.', include: [], exclude: [] }),
    flagsmith: z
      .object({
        baseUrl: z.string().min(1).optional(),
        project: z.union([z.string().min(1), z.number().int().positive()]),
        environment: z.string().min(1).optional(),
        environments: z.record(z.string().min(1), z.string().min(1)).optional(),
      })
      .strict()
      .refine(
        (value) =>
          value.environment !== undefined ||
          (value.environments !== undefined && Object.keys(value.environments).length > 0),
        { message: 'flagsmith.environment or flagsmith.environments is required' },
      ),
  })
  .strict();
export type FlagdoctorConfig = z.infer<typeof flagdoctorConfigSchema>;
