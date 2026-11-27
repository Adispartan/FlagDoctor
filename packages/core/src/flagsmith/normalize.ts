import {
  type FeatureEnvironmentState,
  type FeatureType,
  type FlagSnapshot,
  type NormalizedFeature,
} from '@flagdoctor/shared-types';
import type { EnvironmentDto, FeatureDto, FeatureStateDto, ProjectDto } from './dto.js';

export interface SnapshotInput {
  project: ProjectDto;
  environment: EnvironmentDto;
  features: readonly FeatureDto[];
  states: readonly FeatureStateDto[];
  fetchedAt?: Date;
}

/** The Management API reports STANDARD/MULTIVARIATE; anything else is unknown. */
export function normalizeFeatureType(type: string | null | undefined): FeatureType {
  return type === 'STANDARD' || type === 'MULTIVARIATE' ? type : 'unknown';
}

function toEnvironmentState(
  state: FeatureStateDto | undefined,
  environmentId: number,
): FeatureEnvironmentState | null {
  if (!state) return null;
  return {
    environmentId: state.environment === environmentId ? environmentId : null,
    enabled: state.enabled,
    value: state.feature_state_value,
    valueAvailable: state.feature_state_value !== undefined,
  };
}

/** Join raw API DTOs into the framework-independent FlagSnapshot contract. */
export function buildFlagSnapshot(input: SnapshotInput): FlagSnapshot {
  const environmentDefaults = new Map<number, FeatureStateDto>();
  for (const state of input.states) {
    // Only environment defaults; identity and segment overrides are not snapshot state.
    if (state.identity != null || state.feature_segment != null) continue;
    if (state.environment != null && String(state.environment) !== String(input.environment.id)) {
      continue;
    }
    if (!environmentDefaults.has(state.feature)) environmentDefaults.set(state.feature, state);
  }

  const features: Record<string, NormalizedFeature> = {};
  for (const feature of input.features) {
    features[feature.name] = {
      id: feature.id,
      name: feature.name,
      type: normalizeFeatureType(feature.type),
      archived: feature.is_archived === true,
      defaultEnabled: feature.default_enabled ?? null,
      environments: {
        [input.environment.api_key]: toEnvironmentState(
          environmentDefaults.get(feature.id),
          input.environment.id,
        ),
      },
    };
  }

  return {
    project: {
      id: input.project.id,
      name: input.project.name,
      uuid: input.project.uuid ?? null,
    },
    environment: {
      id: input.environment.id,
      key: input.environment.api_key,
      name: input.environment.name,
    },
    fetchedAt: (input.fetchedAt ?? new Date()).toISOString(),
    features,
  };
}
