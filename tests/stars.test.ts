import { describe, it, expect } from 'vitest';
import { bvToTemp, tempToRgb, sampleMagnitude, galToEq, radecToVec, eqToScene, starAppearance, BRIGHT_STARS } from '../src/render/stars';

const toRaDec = (v: number[]) => {
  let ra = (Math.atan2(v[1], v[0]) * 180) / Math.PI;
  if (ra < 0) ra += 360;
  return [ra, (Math.asin(v[2]) * 180) / Math.PI];
};

describe('star catalogue approximation', () => {
  it('B−V 0.65 (the Sun) gives ~5800 K; blue and red stars bracket it', () => {
    expect(bvToTemp(0.65)).toBeGreaterThan(5600);
    expect(bvToTemp(0.65)).toBeLessThan(6000);
    expect(bvToTemp(-0.2)).toBeGreaterThan(12000);
    expect(bvToTemp(1.85)).toBeLessThan(3700);
  });
  it('hot stars are blue, cool stars red', () => {
    const hot = tempToRgb(20000), cool = tempToRgb(3200);
    expect(hot[2]).toBeGreaterThan(hot[0]);
    expect(cool[0]).toBeGreaterThan(cool[2]);
  });
  it('galactic centre and north galactic pole land at the right RA/Dec', () => {
    const [ra, dec] = toRaDec(galToEq(0, 0));
    expect(ra).toBeCloseTo(266.4, 0);
    expect(dec).toBeCloseTo(-28.94, 0);
    const [rp, dp] = toRaDec(galToEq(0, Math.PI / 2));
    expect(rp).toBeCloseTo(192.86, 0);
    expect(dp).toBeCloseTo(27.13, 0);
  });
  it('magnitude sampling: bounded, and ~2.8× more stars per fainter magnitude', () => {
    let n5 = 0, n6 = 0;
    for (let i = 0; i < 20000; i++) {
      const m = sampleMagnitude((i + 0.5) / 20000, 6.5);
      expect(m).toBeGreaterThanOrEqual(2.5 - 1e-9);
      expect(m).toBeLessThanOrEqual(6.5 + 1e-9);
      if (m >= 4.5 && m < 5.5) n5++;
      if (m >= 5.5 && m < 6.5) n6++;
    }
    expect(n6 / n5).toBeCloseTo(Math.pow(10, 0.45), 1);
  });
  it('Polaris sits near the ecliptic-frame direction of the celestial pole (23.44° from ecliptic north)', () => {
    const p = BRIGHT_STARS.find((s) => s[0] === 'Polaris')!;
    const v = eqToScene(radecToVec(p[1], p[2]));
    const angFromUp = (Math.acos(v[1]) * 180) / Math.PI;
    expect(angFromUp).toBeGreaterThan(22.5);
    expect(angFromUp).toBeLessThan(24.5);
  });
  it('brighter stars draw larger, capped discs', () => {
    expect(starAppearance(-1.46).r).toBeGreaterThan(starAppearance(2).r);
    expect(starAppearance(-1.46).r).toBeLessThanOrEqual(4.6);
    expect(starAppearance(6.5).r).toBeGreaterThanOrEqual(0.7);
  });
});
