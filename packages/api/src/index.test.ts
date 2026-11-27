import { describe, expect, it } from 'vitest';
import { describeApi } from '@flagdoctor/api';

describe('api placeholder', () => {
  it('exports a clearly labelled foundation entry point', () => {
    expect(describeApi()).toBe('@flagdoctor/api (foundation)');
  });
});
