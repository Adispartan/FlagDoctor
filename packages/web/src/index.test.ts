import { describe, expect, it } from 'vitest';
import { describeWeb } from '@flagdoctor/web';

describe('web placeholder', () => {
  it('exports a clearly labelled foundation entry point', () => {
    expect(describeWeb()).toBe('@flagdoctor/web (foundation)');
  });
});
