import { describe, expect, it } from 'vitest';
import { buildFlagSnapshot, normalizeFeatureType } from '@flagdoctor/core';
import {
  environmentsFixture,
  featureStatesFixture,
  projectsFixture,
} from '../../test/fixtures/api-responses.js';

const project = projectsFixture.results[0]!;
const environment = environmentsFixture.results[0]!;

describe('normalizeFeatureType', () => {
  it('maps documented API types and preserves unknown values explicitly', () => {
    expect(normalizeFeatureType('STANDARD')).toBe('STANDARD');
    expect(normalizeFeatureType('MULTIVARIATE')).toBe('MULTIVARIATE');
    expect(normalizeFeatureType(null)).toBe('unknown');
    expect(normalizeFeatureType('SOMETHING_NEW')).toBe('unknown');
  });
});

describe('buildFlagSnapshot', () => {
  it('normalizes project, environment and feature state without leaking raw DTOs', () => {
    const snapshot = buildFlagSnapshot({
      project,
      environment,
      features: [
        {
          id: 1,
          name: 'new_checkout',
          type: 'STANDARD',
          is_archived: false,
          default_enabled: true,
        },
        {
          id: 2,
          name: 'legacy_banner',
          type: 'STANDARD',
          is_archived: true,
          default_enabled: false,
        },
        { id: 3, name: 'pricing_v2', type: 'MULTIVARIATE', is_archived: false },
        { id: 4, name: 'no_state', type: null },
      ],
      states: featureStatesFixture.results,
      fetchedAt: new Date('2026-11-27T00:00:00.000Z'),
    });

    expect(snapshot).toMatchObject({
      project: { id: 42, name: 'payments' },
      environment: { id: 11, key: 'env_client_key_prod', name: 'production' },
      fetchedAt: '2026-11-27T00:00:00.000Z',
    });
    expect(Object.keys(snapshot.features)).toEqual([
      'new_checkout',
      'legacy_banner',
      'pricing_v2',
      'no_state',
    ]);
    const checkout = snapshot.features.new_checkout!;
    expect(checkout).toMatchObject({
      id: 1,
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
    });
    expect(checkout.environments.env_client_key_prod).toMatchObject({
      enabled: true,
      value: 'variant-a',
      valueAvailable: true,
    });
    expect(snapshot.features.legacy_banner?.archived).toBe(true);
    expect(snapshot.features.pricing_v2?.type).toBe('MULTIVARIATE');
    expect(snapshot.features.no_state?.type).toBe('unknown');
    expect(snapshot.features.no_state?.environments.env_client_key_prod).toBeNull();
    expect(Object.keys(checkout)).not.toContain('environment_feature_state');
  });

  it('ignores identity and segment overrides and respects environment ids', () => {
    const snapshot = buildFlagSnapshot({
      project,
      environment,
      features: [{ id: 1, name: 'flag', type: 'STANDARD' }],
      states: [
        { feature: 1, enabled: false, feature_state_value: 'default', identity: 9 },
        { feature: 1, enabled: false, feature_state_value: 'segment', feature_segment: 4 },
        { feature: 1, enabled: false, feature_state_value: 'other env', environment: 99 },
        { feature: 1, enabled: true, feature_state_value: 'correct', environment: 11 },
      ],
    });

    expect(snapshot.features.flag?.environments.env_client_key_prod).toMatchObject({
      enabled: true,
      value: 'correct',
    });
  });

  it('represents missing values as unavailable while preserving null as a value', () => {
    const snapshot = buildFlagSnapshot({
      project,
      environment,
      features: [
        { id: 1, name: 'missing_value', type: 'STANDARD' },
        { id: 2, name: 'null_value', type: 'STANDARD' },
      ],
      states: [
        { feature: 1, enabled: false },
        { feature: 2, enabled: false, feature_state_value: null },
      ],
    });

    expect(snapshot.features.missing_value?.environments.env_client_key_prod).toMatchObject({
      valueAvailable: false,
    });
    expect(snapshot.features.null_value?.environments.env_client_key_prod).toMatchObject({
      value: null,
      valueAvailable: true,
    });
  });
});
