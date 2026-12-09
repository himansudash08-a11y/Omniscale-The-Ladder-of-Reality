import { describe, it, expect } from 'vitest';
import { solveKepler, planetHelio, planetElements, periodDays, moonGeocentric, earthHelioKm, cometHelio, COMETS, AU_KM, JPL, K_DEG, positionFromElements } from '../src/physics/kepler';

const norm = (v: number[]) => Math.hypot(v[0], v[1], v[2]);
const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const ang = (a: number[], b: number[]) => (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (norm(a) * norm(b))) * 180) / Math.PI;
const utc = (s: string) => (Date.parse(s) - Date.UTC(2000, 0, 1, 12)) / 86400000;

describe('Kepler equation solver', () => {
  it('satisfies M = E − e sin E across eccentricities, including near-parabolic', () => {
    for (const e of [0, 0.0167, 0.2, 0.6, 0.9, 0.967, 0.995, 0.9999]) {
      for (let k = -20; k <= 20; k++) {
        const M = k * 0.33;
        const E = solveKepler(M, e);
        const Mr = M - 2 * Math.PI * Math.floor((M + Math.PI) / (2 * Math.PI));
        expect(Math.abs(E - e * Math.sin(E) - Mr)).toBeLessThan(1e-10);
      }
    }
  });
  it('circular orbit: E = M', () => {
    expect(solveKepler(1.234, 0)).toBeCloseTo(1.234, 12);
  });
  it('position radius stays between perihelion and aphelion', () => {
    for (let M = 0; M < 6.3; M += 0.1) {
      const r = norm(positionFromElements({ a: 2, e: 0.5, i: 0.3, node: 1, peri: 2, M }));
      expect(r).toBeGreaterThanOrEqual(1 - 1e-9);
      expect(r).toBeLessThanOrEqual(3 + 1e-9);
    }
  });
});

describe('JPL planetary ephemeris', () => {
  it('Earth–Moon barycentre at J2000 ≈ (−0.177, 0.967, 0) AU', () => {
    const p = planetHelio('earth', 0);
    expect(p[0]).toBeCloseTo(-0.177, 2);
    expect(p[1]).toBeCloseTo(0.967, 2);
    expect(Math.abs(p[2])).toBeLessThan(1e-4);
  });
  it('Earth is closest to the Sun in early January and farthest in early July', () => {
    const jan = norm(planetHelio('earth', utc('2024-01-03T00:00Z')));
    const jul = norm(planetHelio('earth', utc('2024-07-05T00:00Z')));
    expect(jan).toBeCloseTo(0.9833, 3);
    expect(jul).toBeCloseTo(1.0167, 3);
  });
  it('mean motions match sidereal periods (Mars 687 d, Jupiter 11.86 yr)', () => {
    expect(36525 * 360 / JPL.mars.rate[3]).toBeCloseTo(686.98, 0);
    expect(36525 * 360 / JPL.jupiter.rate[3] / 365.25).toBeCloseTo(11.86, 1);
    expect(periodDays(1)).toBeCloseTo(365.2569, 2);
  });
  it('the great Mars opposition of 27 Aug 2003 brought Mars within ~0.373 AU', () => {
    const d = utc('2003-08-27T10:00Z');
    expect(norm(sub(planetHelio('mars', d), planetHelio('earth', d)))).toBeCloseTo(0.3727, 2);
  });
  it('Saturn and Jupiter were in great conjunction on 21 Dec 2020 (≈0.1° apart from Earth)', () => {
    const d = utc('2020-12-21T18:00Z');
    const e = planetHelio('earth', d);
    expect(ang(sub(planetHelio('jupiter', d), e), sub(planetHelio('saturn', d), e))).toBeLessThan(0.5);
  });
  it('freezes secular rates far from J2000 but keeps the orbit bound', () => {
    const el = planetElements('mercury', 365.25 * 1e6);
    expect(el.e).toBeGreaterThan(0);
    expect(el.e).toBeLessThan(0.3);
  });
});

describe('Moon and eclipses', () => {
  it('distance stays between perigee and apogee', () => {
    for (let d = 0; d < 400; d += 3.7) {
      const r = norm(moonGeocentric(d));
      expect(r).toBeGreaterThan(355000);
      expect(r).toBeLessThan(407500);
    }
  });
  it('total solar eclipse 21 Aug 2017 18:26 UTC: Moon within 0.6° of the Sun', () => {
    const d = utc('2017-08-21T18:26Z');
    const e = earthHelioKm(d);
    const sunFromEarth = [-e[0], -e[1], -e[2]];
    expect(ang(moonGeocentric(d), sunFromEarth)).toBeLessThan(0.6);
  });
  it('total lunar eclipse 8 Nov 2022 11:00 UTC: Moon opposite the Sun (>179°)', () => {
    const d = utc('2022-11-08T11:00Z');
    const e = earthHelioKm(d);
    expect(ang(moonGeocentric(d), [-e[0], -e[1], -e[2]])).toBeGreaterThan(179);
  });
});

describe('comets', () => {
  it("Halley's perihelion on 9 Feb 1986 at q ≈ 0.586 AU", () => {
    const h = COMETS.find((c) => c.id === 'halley')!;
    expect(norm(cometHelio(h, utc('1986-02-09T12:00Z')))).toBeCloseTo(0.586, 2);
    expect(h.a * (1 + h.e)).toBeGreaterThan(35); // aphelion beyond Neptune
  });
  it('Halley period ≈ 75.3 yr', () => {
    const h = COMETS.find((c) => c.id === 'halley')!;
    expect(360 / (K_DEG / Math.pow(h.a, 1.5)) / 365.25).toBeCloseTo(75.3, 0);
  });
  it('AU constant', () => expect(AU_KM).toBeCloseTo(1.495978707e8, -2));
});
