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
