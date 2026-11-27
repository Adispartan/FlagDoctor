import type { ExpectedType } from '@flagdoctor/shared-types';

export interface SdkMethod {
  readonly sdk: string;
  readonly expectedType: ExpectedType;
}

/** Verified from the Flagsmith JavaScript client API reference (2026-11-27). */
export const JS_SDK_METHODS: Readonly<Record<string, SdkMethod>> = {
  hasFeature: { sdk: 'flagsmith-js-client', expectedType: 'boolean' },
  getValue: { sdk: 'flagsmith-js-client', expectedType: 'unknown' },
};

/** Verified from the flagsmith-java-client source (2026-11-27). */
export const JAVA_SDK_METHODS: Readonly<Record<string, SdkMethod>> = {
  isFeatureEnabled: { sdk: 'flagsmith-java-client', expectedType: 'boolean' },
  getFeatureValue: { sdk: 'flagsmith-java-client', expectedType: 'unknown' },
  getFlag: { sdk: 'flagsmith-java-client', expectedType: 'unknown' },
};

export const JS_SDK_IMPORTS = [
  '@flagsmith/flagsmith',
  '@flagsmith/nodejs',
  '@flagsmith/react-native',
] as const;

export const JAVA_SDK_IMPORTS = [
  'com.flagsmith.FlagsmithClient',
  'com.flagsmith.models.Flags',
] as const;
