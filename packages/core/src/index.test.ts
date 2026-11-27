import { describe, expect, it } from 'vitest';
import { describeCore } from '@flagdoctor/core';

describe('core placeholder', () => {
  it('exports a clearly labelled foundation entry point', () => {
    expect(describeCore()).toBe('@flagdoctor/core (foundation)');
  });
});
