import { describe, expect, it } from 'vitest';
import { describeCli } from '@flagdoctor/cli';

describe('cli placeholder', () => {
  it('exports a clearly labelled foundation entry point', () => {
    expect(describeCli()).toBe('@flagdoctor/cli (foundation)');
  });
});
