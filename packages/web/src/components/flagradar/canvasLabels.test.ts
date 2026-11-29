import { describe, expect, it } from 'vitest';
import { flagLabelLimit, labelScale, MAX_ZOOM, MIN_ZOOM } from './GalaxyCanvas.js';

describe('landscape label sizing', () => {
  it('keeps labels at their normal size when zoomed in or at 100%', () => {
    expect(labelScale(1)).toBe(1);
    expect(labelScale(MAX_ZOOM)).toBe(1);
  });

  it('grows labels as the graph shrinks, so on-screen size stays about the same', () => {
    // At 50% a 12px label used to render at 6px; now it stays 12px on screen.
    const scale = labelScale(0.5);
    expect(scale).toBeCloseTo(2, 5);
    expect(12 * scale * 0.5).toBeCloseTo(12, 5);
  });

  it('caps the growth so labels cannot swallow the whole graph', () => {
    expect(labelScale(MIN_ZOOM)).toBeLessThanOrEqual(2.4);
    expect(labelScale(0.01)).toBe(2.4);
  });

  it('shortens flag names as the graph gets denser', () => {
    expect(flagLabelLimit(1)).toBe(24);
    expect(flagLabelLimit(0.6)).toBe(20);
    expect(flagLabelLimit(0.45)).toBe(16);
    expect(flagLabelLimit(0.2)).toBe(12);
  });

  it('lets large projects zoom out far enough to fit in one view', () => {
    expect(MIN_ZOOM).toBeLessThan(0.35);
  });
});
