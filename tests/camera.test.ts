import { describe, it, expect } from 'vitest';
import { flyProfile } from '../src/sol/camera';

describe('fly-to profile', () => {
  it('starts and ends at the requested distances', () => {
    expect(flyProfile(1e4, 1e6, 1e8, 0)).toBeCloseTo(1e4, 0);
    expect(flyProfile(1e4, 1e6, 1e8, 1)).toBeCloseTo(1e6, -1);
  });
  it('pulls back mid-flight on long hops so the journey is visible', () => {
    const mid = flyProfile(1e5, 1e5, 7.8e8, 0.5);
    expect(mid).toBeGreaterThan(1e8);
  });
  it('no pull-back for short hops', () => {
    expect(flyProfile(1e5, 2e5, 1e4, 0.5)).toBeLessThan(2e5);
  });
});
