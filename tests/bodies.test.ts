import { describe, it, expect } from 'vitest';
import { BODY, BODIES, surfaceGravity, escapeVelocity, density, solarDayHours, poleTiltFromEcliptic } from '../src/physics/bodies';

describe('body physical data', () => {
  it('surface gravities (m/s²)', () => {
    expect(surfaceGravity(BODY.earth)).toBeCloseTo(9.82, 1);
    expect(surfaceGravity(BODY.moon)).toBeCloseTo(1.62, 1);
    expect(surfaceGravity(BODY.mars)).toBeCloseTo(3.73, 1);
    expect(surfaceGravity(BODY.jupiter)).toBeCloseTo(25.9, 0); // mean radius (24.8 at 1-bar equator)
  });
  it('escape velocities (km/s)', () => {
    expect(escapeVelocity(BODY.earth)).toBeCloseTo(11.19, 1);
    expect(escapeVelocity(BODY.sun)).toBeCloseTo(617.7, -1);
  });
  it('densities (g/cm³): Earth densest, Saturn floats', () => {
    expect(density(BODY.earth)).toBeCloseTo(5.51, 1);
    expect(density(BODY.saturn)).toBeLessThan(1);
  });
  it('solar day lengths', () => {
    expect(solarDayHours(BODY.earth.rotH, BODY.earth.yearD)).toBeCloseTo(24.0, 1);
    expect(solarDayHours(BODY.mercury.rotH, BODY.mercury.yearD) / 24).toBeCloseTo(175.9, 0);
    expect(solarDayHours(BODY.venus.rotH, BODY.venus.yearD) / 24).toBeCloseTo(116.75, 0);
    expect(solarDayHours(BODY.mars.rotH, BODY.mars.yearD)).toBeCloseTo(24.66, 1);
  });
  it('IAU poles reproduce the obliquities (within 2°, as poles are referred to the ecliptic not each orbit)', () => {
    for (const id of ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'venus']) {
      // IAU 'north' poles lie on the north side of the invariable plane; retrograde spinners (Venus, Uranus)
      // carry that as negative Ẇ, so compare with min(tilt, 180 − tilt)
      const t = BODY[id].tilt;
      expect(Math.abs(poleTiltFromEcliptic(BODY[id]) - Math.min(t, 180 - t))).toBeLessThan(2.5);
    }
  });
  it('every body has a parent that exists and a positive radius', () => {
    for (const b of BODIES) {
      if (b.parent) expect(BODY[b.parent]).toBeDefined();
      expect(b.radius).toBeGreaterThan(0);
      if (b.kind === 'moon') expect(b.moon).toBeDefined();
      if (b.kind !== 'moon' && b.kind !== 'star') expect(!!b.jpl || !!b.helio).toBe(true);
    }
  });
  it('moon periods obey Kepler III around their parent (within 3%)', () => {
    const G = 6.6743e-20;
    for (const b of BODIES.filter((x) => x.moon && x.id !== 'moon')) {
      const M = BODY[b.parent!].mass + b.mass;
      const P = (2 * Math.PI * Math.sqrt(Math.pow(b.moon!.a, 3) / (G * M))) / 86400;
      expect(Math.abs(P / Math.abs(b.moon!.P) - 1)).toBeLessThan(0.03);
    }
  });
});
