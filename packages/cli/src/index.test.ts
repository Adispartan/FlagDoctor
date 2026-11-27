import { describe, expect, it } from 'vitest';
import { describeCli } from '@flagdoctor/cli';

describe('cli descriptor', () => {
  it('reports the implemented Phase 1C commands', () => {
    expect(describeCli()).toBe('@flagdoctor/cli (phase-1c: init and scan)');
  });
});
