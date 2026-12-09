import { describe, it, expect } from 'vitest';
import { saturnRingOpacity, ringOpacity, ringProfile } from '../src/physics/rings';
import { CRAFT, craftPosition, parkerPosition, PARKER } from '../src/physics/craft';
import { planetHelio, ymdToDays, K_DEG } from '../src/physics/kepler';

const norm = (v: number[]) => Math.hypot(v[0], v[1], v[2]);

describe('Saturn ring profile', () => {
  it('B ring is opaque, C ring and Cassini Division are thin, gaps are empty', () => {
    expect(saturnRingOpacity(105000)).toBeGreaterThan(0.8);
    expect(saturnRingOpacity(85000)).toBeLessThan(0.35);
    expect(saturnRingOpacity(120000)).toBeLessThan(0.15);
    expect(saturnRingOpacity(133577)).toBeLessThan(0.05); // Encke gap
    expect(saturnRingOpacity(128000)).toBeGreaterThan(0.4); // A ring
    expect(saturnRingOpacity(140180)).toBeGreaterThan(0.3); // F ring
    expect(saturnRingOpacity(138500)).toBeLessThan(0.02); // Roche Division
  });
  it('Uranus epsilon ring is present; profiles have the right size', () => {
    expect(ringOpacity('uranus', 51149)).toBeGreaterThan(0.5);
    expect(ringOpacity('uranus', 50000)).toBeLessThan(0.01);
    expect(ringProfile('saturn', 512).length).toBe(2048);
  });
});

describe('spacecraft (approximate)', () => {
  it('pass through their encounter planets on the encounter dates', () => {
    for (const c of CRAFT) for (const w of c.waypoints) {
      const p = craftPosition(c, w.days)!;
      const q = planetHelio(w.body, w.days);
      expect(norm([p[0] - q[0], p[1] - q[1], p[2] - q[2]])).toBeLessThan(1e-6);
    }
  });
  it('do not exist before launch', () => {
    expect(craftPosition(CRAFT[0], CRAFT[0].launch - 10)).toBeNull();
  });
  it('heliocentric distances in Jan 2025 match published values (V1 ~165, V2 ~138, NH ~61 AU) within 5 AU', () => {
    const d = ymdToDays(2025, 1, 1);
    const r = (id: string) => norm(craftPosition(CRAFT.find((c) => c.id === id)!, d)!);
    expect(Math.abs(r('voyager1') - 165)).toBeLessThan(5);
    expect(Math.abs(r('voyager2') - 138)).toBeLessThan(5);
    expect(Math.abs(r('newhorizons') - 61)).toBeLessThan(5);
  });
  it('Parker Solar Probe: 88-day orbit reaching 0.046 AU on 24 Dec 2024', () => {
    const a = (PARKER.q + PARKER.Q) / 2;
    expect(360 / (K_DEG / Math.pow(a, 1.5))).toBeCloseTo(88, 0);
    expect(norm(parkerPosition(PARKER.tp)!)).toBeCloseTo(0.046, 3);
  });
});
