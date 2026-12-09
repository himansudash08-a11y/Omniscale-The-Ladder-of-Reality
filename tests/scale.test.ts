import { describe, it, expect } from 'vitest';
import { radialMap, displayRadius, moonDistance, AU } from '../src/sol/scale';
import { BODIES, BODY } from '../src/physics/bodies';
import { RING_EXTENT } from '../src/physics/rings';

describe('true ↔ explorer scale', () => {
  it('s = 0 is exactly true scale', () => {
    expect(radialMap(5.2 * AU, 0)).toBeCloseTo(5.2 * AU, 0);
    expect(displayRadius(6371, 0)).toBeCloseTo(6371, 6);
    expect(moonDistance(384400, 6371, 0)).toBeCloseTo(384400, 6);
  });
  it('explorer compresses distances monotonically and keeps Earth at 1 AU', () => {
    expect(radialMap(AU, 1)).toBeCloseTo(AU, 0);
    let prev = 0;
    for (const r of [0.39, 0.72, 1, 1.52, 5.2, 9.5, 19, 30, 40, 100, 1e4]) {
      const m = radialMap(r * AU, 1);
      expect(m).toBeGreaterThan(prev);
      prev = m;
    }
  });
  it('every moon stays outside its enlarged parent at every s', () => {
    for (const b of BODIES.filter((x) => x.moon)) {
      const p = BODY[b.parent!];
      for (const s of [0, 0.25, 0.5, 0.75, 1]) {
        expect(moonDistance(b.moon!.a, p.radius, s)).toBeGreaterThan(displayRadius(p.radius, s) + displayRadius(b.radius, s));
      }
    }
  });
  it('Mimas clears Saturn’s enlarged rings in explorer scale', () => {
    const k = displayRadius(58232, 1) / 58232;
    expect(moonDistance(185539, 58232, 1)).toBeGreaterThan(RING_EXTENT.saturn[1] * k);
  });
  it('explorer Sun is smaller than Mercury’s perihelion distance', () => {
    expect(displayRadius(695700, 1, true)).toBeLessThan(radialMap(0.307 * AU, 1) * 0.5);
  });
});
