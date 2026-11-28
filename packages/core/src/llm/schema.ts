import { z } from 'zod';
import { severitySchema } from '@flagdoctor/shared-types';

export const llmFindingSchema = z.object({
  flagName: z.string().nullable().default(null),
  filePath: z.string().nullable().default(null),
  severity: severitySchema.default('info'),
  message: z.string().min(1),
  suggestion: z.string().nullable().default(null),
});

export const llmAnalysisResponseSchema = z.object({
  summary: z.string().default(''),
  findings: z.array(llmFindingSchema).default([]),
});
export type LlmAnalysisResponse = z.infer<typeof llmAnalysisResponseSchema>;
