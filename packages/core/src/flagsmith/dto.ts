import { z } from 'zod';

/**
 * Raw Management API DTOs. These schemas are private to the adapter: normalized
 * types in @flagdoctor/shared-types are what the rest of core consumes.
 * Verified against https://api.flagsmith.com/api/v1/swagger.json (2026-11-27).
 */
export const projectDtoSchema = z.object({
  id: z.number().int(),
  uuid: z.string().nullish(),
  name: z.string(),
  organisation: z.number().int().nullish(),
});

export const environmentDtoSchema = z.object({
  id: z.number().int(),
  uuid: z.string().nullish(),
  name: z.string(),
  api_key: z.string(),
  project: z.number().int(),
});

export const featureDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.string().nullish(),
  default_enabled: z.boolean().nullish(),
  initial_value: z.unknown().nullish(),
  is_archived: z.boolean().nullish(),
});

export const featureStateDtoSchema = z.object({
  id: z.number().int().nullish(),
  feature: z.number().int(),
  enabled: z.boolean(),
  feature_state_value: z.unknown().nullish(),
  identity: z.unknown().nullish(),
  feature_segment: z.unknown().nullish(),
  environment: z.union([z.number().int(), z.string(), z.null()]).nullish(),
});

export type ProjectDto = z.infer<typeof projectDtoSchema>;
export type EnvironmentDto = z.infer<typeof environmentDtoSchema>;
export type FeatureDto = z.infer<typeof featureDtoSchema>;
export type FeatureStateDto = z.infer<typeof featureStateDtoSchema>;
