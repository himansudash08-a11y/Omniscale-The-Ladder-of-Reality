import { describe, it, expect } from 'vitest';
import { PLANETS, MOON, keplerPeriodDays, meanLongitude, heliocentric, daysSinceJ2000, dateFromDays, displayOrbit, J2000_MS } from '../src/physics/orbits';

describe('orbital periods', () => {
  it('Earth’s sidereal year is 365.256 days', () => {
    expect(PLANETS.find((p) => p.name === 'Earth')!.period).toBeCloseTo(365.256, 3);
  });
  it('every planet’s period agrees with Kepler’s third law (GM☉) to within 0.5%', () => {
    for (const p of PLANETS) {
      const k = keplerPeriodDays(p.a);
      expect(Math.abs(k - p.period) / p.period, p.name).toBeLessThan(0.005);
    }
  });
  it('periods increase with distance; T²/a³ ≈ 1 yr²/AU³', () => {
    for (let i = 1; i < PLANETS.length; i++) expect(PLANETS[i].period).toBeGreaterThan(PLANETS[i - 1].period);
    for (const p of PLANETS) expect((p.period / 365.256) ** 2 / p.a ** 3).toBeCloseTo(1, 1);
  });
  it('Moon’s sidereal month is 27.32 days', () => {
    expect(MOON.period).toBeCloseTo(27.3217, 3);
  });
  it('a body returns to the same longitude after one period', () => {
    for (const p of PLANETS) {
      const a = meanLongitude(p, 1234.5);
      const b = meanLongitude(p, 1234.5 + p.period);
      expect(Math.abs(Math.sin(a - b))).toBeLessThan(1e-9);
    }
  });
  it('heliocentric positions lie on a circle of radius a, inclined by i', () => {
    for (const p of PLANETS) {
      const [x, y, z] = heliocentric(p, 777);
      expect(Math.hypot(x, y, z)).toBeCloseTo(p.a, 9);
      expect(Math.abs(y)).toBeLessThanOrEqual(p.a * Math.sin((p.incl * Math.PI) / 180) + 1e-12);
    }
  });
  it('axial tilts are the real values (Earth 23.44°, Uranus 97.77°)', () => {
    expect(PLANETS[2].tilt).toBe(23.44);
    expect(PLANETS[6].tilt).toBeCloseTo(97.77);
  });
  it('J2000 day count round-trips through dates', () => {
    expect(daysSinceJ2000(new Date(J2000_MS))).toBe(0);
    const d = new Date(Date.UTC(2026, 11, 9, 6, 0, 0));
    expect(dateFromDays(daysSinceJ2000(d)).getTime()).toBe(d.getTime());
  });
  it('compressed display orbits preserve ordering', () => {
    for (let i = 1; i < PLANETS.length; i++) expect(displayOrbit(PLANETS[i].a)).toBeGreaterThan(displayOrbit(PLANETS[i - 1].a));
  });
});
