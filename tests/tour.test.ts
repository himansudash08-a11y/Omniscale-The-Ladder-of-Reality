import { describe, it, expect } from 'vitest';
import { installDom } from './harness';
installDom();

describe('Grand Tour script', async () => {
  const { TOUR, tourDuration } = await import('../src/core/tour');
  const { findLevel, WING_A, WING_B } = await import('../src/levels/registry');
  it('lasts between 4 and 5 minutes', () => {
    expect(tourDuration()).toBeGreaterThanOrEqual(240);
    expect(tourDuration()).toBeLessThanOrEqual(300);
  });
  it('every segment points at a real level and has narration', () => {
    for (const s of TOUR) {
      expect(findLevel(s.key), s.key).toBeDefined();
      expect(s.lines.length).toBeGreaterThan(0);
      expect(s.dur).toBeGreaterThan(5);
    }
  });
  it('visits every level of both wings', () => {
    const keys = new Set(TOUR.map((s) => s.key));
    for (const l of [...WING_A, ...WING_B]) expect(keys.has(l.key), l.key).toBe(true);
  });
});
