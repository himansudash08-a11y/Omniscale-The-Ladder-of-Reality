import { describe, it, expect } from 'vitest';
import * as D from '../src/physics/deeptime';

describe('solar evolution model', () => {
  it('today: 1 L☉, 1 R☉, 5772 K', () => {
    const s = D.sunAt(0);
    expect(s.L).toBeCloseTo(1, 5);
    expect(s.R).toBeCloseTo(1, 5);
    expect(s.T).toBeCloseTo(5772, 0);
    expect(s.phase).toBe('main');
  });
  it('brightens ~1% per 100 Myr (8–12% in 1 Gyr), agreeing with Gough', () => {
    const r = D.sunAt(1e9).L;
    expect(r).toBeGreaterThan(1.08);
    expect(r).toBeLessThan(1.12);
    expect(D.goughLuminosity(5.57)).toBeCloseTo(r, 1);
  });
  it('faint young Sun ~70% at ZAMS', () => {
    expect(D.sunAt(-4.57e9).L).toBeCloseTo(0.7, 2);
  });
  it('red-giant tip: ~2,730 L☉, ~256 R☉ (>1 AU), 0.668 M☉', () => {
    const s = D.sunState(D.RGB_TIP_GYR);
    expect(s.L).toBeCloseTo(2730, -1);
    expect(D.sunRadiusAU(s.R)).toBeGreaterThan(1.1);
    expect(s.M).toBeCloseTo(0.668, 3);
    expect(s.T).toBeLessThan(3500);
  });
  it('white dwarf: Earth-sized, cools below 5,000 K within ~10 Gyr and to a black dwarf eventually', () => {
    const w = D.sunState(D.WD_START_GYR + 10);
    expect(w.phase).toBe('wd');
    expect(w.R * 695700).toBeCloseTo(8766, -2);
    expect(w.T).toBeLessThan(5500);
    expect(D.sunState(D.WD_START_GYR + 1e6).phase).toBe('bd');
  });
  it('orbits widen as the Sun loses mass: Mars 1.524 → ~2.8 AU', () => {
    expect(1.524 * D.orbitExpansion(9e9)).toBeCloseTo(2.8, 1);
  });
  it('habitable zone today ≈ 0.97–1.67 AU', () => {
    const [i, o] = D.habitableZone(1);
    expect(i).toBeCloseTo(0.97, 2);
    expect(o).toBeCloseTo(1.67, 2);
  });
});

describe('Moon and day length', () => {
  it('recession today = 3.83 cm/yr', () => {
    const da = (D.moonDistance(1000) - D.moonDistance(0)) * 1e5 / 1000; // cm/yr
    expect(da).toBeCloseTo(3.83, 2);
  });
  it('past anchor: 2.46 Gyr ago ≈ 321,800 km (Lantink 2022)', () => {
    expect(D.moonDistance(-2.46e9)).toBeCloseTo(321800, -2);
  });
  it('day lengthens ~2 ms per century today (angular momentum)', () => {
    const dms = (D.dayLengthHours(100) - D.dayLengthHours(0)) * 3600 * 1000;
    expect(dms).toBeGreaterThan(1.5);
    expect(dms).toBeLessThan(3.0);
    expect(D.dayLengthHours(0)).toBeCloseTo(24, 1);
  });
  it('days were shorter in the past (~21–22 h, 620 Myr ago)', () => {
    const h = D.dayLengthHours(-6.2e8);
    expect(h).toBeGreaterThan(20.5);
    expect(h).toBeLessThan(23);
  });
});

describe('Gliese 710 flyby', () => {
  it('today ~19 pc and magnitude ~9.7; closest ~10,700 AU at ~1.29 Myr and brighter than Sirius', () => {
    expect(D.gliese710DistanceAU(0) / 206265).toBeCloseTo(18.5, 0);
    expect(D.gliese710Magnitude(0)).toBeCloseTo(9.6, 0);
    expect(D.gliese710DistanceAU(1.29e6)).toBeCloseTo(10700, -1);
    expect(D.gliese710Magnitude(1.29e6)).toBeLessThan(-1.46);
  });
});

describe('Earth state', () => {
  it('molten Hadean, oceans by ~4.4 Ga, lights now', () => {
    expect(D.earthState(-4.55e9, 'none', 'engulfed').molten).toBeGreaterThan(0.9);
    expect(D.earthState(-4.2e9, 'none', 'engulfed').ocean).toBeGreaterThan(0.9);
    expect(D.earthState(0, 'none', 'engulfed').lights).toBeGreaterThan(0.9);
  });
  it('oceans are gone by ~2.5 Gyr unless Earth is moved outward', () => {
    expect(D.earthState(2.5e9, 'none', 'engulfed').ocean).toBeLessThan(0.05);
    expect(D.earthState(2.5e9, 'D', 'engulfed').ocean).toBeGreaterThan(0.95);
    expect(D.earthState(2.5e9, 'D', 'engulfed').S).toBeCloseTo(1, 1);
  });
  it('engulfment is an explicit toggle', () => {
    expect(D.earthState(7.7e9, 'none', 'engulfed').present).toBe(false);
    expect(D.earthState(7.7e9, 'none', 'survives').present).toBe(true);
  });
  it('branch F switches the lights off within centuries', () => {
    expect(D.civLights(1000, 'F')).toBe(0);
    expect(D.civLights(1000, 'B')).toBe(1);
  });
});

describe('timeline mapping', () => {
  it('round-trips from −4.6 Gyr to 10^110 yr', () => {
    for (const t of [-4.6e9, -4.5e9, -6.6e7, -2.1e4, -1, -0.5, 0, 0.5, 1, 100, 1.29e6, 7.6e9, 1e14, 1e15, 1e37, 1e100]) {
      const u = D.timeToU(t);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
      const back = D.uToTime(u);
      if (Math.abs(t) < 1) expect(back).toBeCloseTo(t, 6);
      else expect(Math.abs(back / t - 1)).toBeLessThan(1e-9);
    }
  });
  it('is monotonic', () => {
    let prev = -Infinity;
    for (let u = 0; u <= 1; u += 0.001) {
      const t = D.uToTime(u);
      expect(t).toBeGreaterThan(prev);
      prev = t;
    }
  });
  it('every event has a tag, uncertainty note and lies on the timeline', () => {
    for (const e of D.EVENTS) {
      expect(['REAL', 'MODEL', 'SPECULATIVE']).toContain(e.tag);
      expect(e.uncertainty.length).toBeGreaterThan(0);
      expect(D.timeToU(e.t)).toBeGreaterThanOrEqual(0);
      if (e.branch) expect(e.tag).toBe('SPECULATIVE');
    }
  });
  it('formats spans', () => {
    expect(D.formatYears(-4.6e9)).toBe('−4.60 billion yr');
    expect(D.formatYears(1.29e6)).toBe('+1.29 million yr');
    expect(D.formatYears(1e100)).toBe('+10^100 yr');
  });
});
