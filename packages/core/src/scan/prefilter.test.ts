import { describe, expect, it } from 'vitest';
import { languageForFile, passesPrefilter } from '@flagdoctor/core';

describe('scanner prefilter', () => {
  it('maps supported source extensions only', () => {
    expect(languageForFile('src/app.js')).toBe('javascript');
    expect(languageForFile('src/app.tsx')).toBe('typescript');
    expect(languageForFile('src/App.java')).toBe('java');
    expect(languageForFile('README.md')).toBeNull();
  });

  it('skips files without SDK or wrapper keywords', () => {
    expect(passesPrefilter('const total = 1 + 2;', ['isEnabled'])).toBe(false);
    expect(passesPrefilter('flagsmith.hasFeature("x")', [])).toBe(true);
    expect(passesPrefilter('features.isEnabled("x")', ['isEnabled'])).toBe(true);
  });
});
