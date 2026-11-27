import { describe, expect, it } from 'vitest';
import {
  confidenceSchema,
  expectedTypeSchema,
  findingOriginSchema,
  referenceResolutionSchema,
  severitySchema,
} from '@flagdoctor/shared-types';

describe('foundational shared contracts', () => {
  it('accepts each documented severity and rejects unknown values', () => {
    expect(severitySchema.parse('error')).toBe('error');
    expect(severitySchema.parse('warning')).toBe('warning');
    expect(severitySchema.parse('info')).toBe('info');
    expect(severitySchema.safeParse('critical').success).toBe(false);
  });

  it('accepts each documented confidence level', () => {
    expect(confidenceSchema.options).toEqual(['high', 'medium', 'low']);
    expect(confidenceSchema.safeParse('certain').success).toBe(false);
  });

  it('accepts each documented expected type', () => {
    expect(expectedTypeSchema.options).toEqual(['boolean', 'number', 'string', 'json', 'unknown']);
    expect(expectedTypeSchema.safeParse('object').success).toBe(false);
  });

  it('accepts each documented reference resolution', () => {
    expect(referenceResolutionSchema.options).toEqual(['literal', 'constant', 'dynamic', 'llm']);
    expect(referenceResolutionSchema.safeParse('guessed').success).toBe(false);
  });

  it('accepts each documented finding origin', () => {
    expect(findingOriginSchema.options).toEqual(['ast', 'llm', 'snapshot']);
    expect(findingOriginSchema.safeParse('runtime').success).toBe(false);
  });
});
