/**
 * Fixtures mirror verified Flagsmith Management API response shapes from the
 * official OpenAPI spec. No real tokens or credentials are included.
 */

export const projectsFixture = {
  results: [
    { id: 42, uuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'payments', organisation: 7 },
    { id: 43, uuid: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'other', organisation: 7 },
  ],
};

export const environmentsFixture = {
  count: 1,
  next: null,
  previous: null,
  results: [
    {
      id: 11,
      uuid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      name: 'production',
      api_key: 'env_client_key_prod',
      project: 42,
    },
  ],
};

export const featurePageOne = {
  count: 3,
  next: 'https://api.flagsmith.com/api/v1/projects/42/features/?page=2&page_size=2',
  previous: null,
  results: [
    {
      id: 1,
      name: 'new_checkout',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: 'control',
      is_archived: false,
      project: 42,
    },
    {
      id: 2,
      name: 'legacy_banner',
      type: 'STANDARD',
      default_enabled: false,
      is_archived: true,
      project: 42,
    },
  ],
};

export const featurePageTwo = {
  count: 3,
  next: null,
  previous: 'https://api.flagsmith.com/api/v1/projects/42/features/?page_size=2',
  results: [
    {
      id: 3,
      name: 'pricing_v2',
      type: 'MULTIVARIATE',
      default_enabled: false,
      is_archived: false,
      project: 42,
    },
  ],
};

export const featureStatesFixture = {
  count: 4,
  next: null,
  previous: null,
  results: [
    {
      id: 101,
      feature: 1,
      enabled: true,
      feature_state_value: 'variant-a',
      environment: 11,
      identity: null,
      feature_segment: null,
    },
    {
      id: 102,
      feature: 2,
      enabled: false,
      feature_state_value: false,
      environment: 11,
      identity: null,
      feature_segment: null,
    },
    {
      id: 103,
      feature: 3,
      enabled: false,
      feature_state_value: null,
      environment: 11,
      identity: null,
      feature_segment: null,
    },
    {
      id: 104,
      feature: 1,
      enabled: true,
      feature_state_value: 'identity-override',
      environment: 11,
      identity: 99,
      feature_segment: null,
    },
  ],
};
