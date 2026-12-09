import { describe, it, expect } from 'vitest';
import { kardashevK, powerForK, HUMANITY_W, TYPES, L_SUN, shellTemperature, yearsToReach, swarmPower, expansionYears, shkadovAccel, planck, fmtW } from '../src/physics/kardashev';

describe('Sagan Kardashev formula', () => {
  it('K = (log10 P − 6)/10 at the canonical anchors', () => {
    expect(kardashevK(1e16)).toBeCloseTo(1, 12);
    expect(kardashevK(1e26)).toBeCloseTo(2, 12);
    expect(kardashevK(1e36)).toBeCloseTo(3, 12);
    expect(kardashevK(1e6)).toBeCloseTo(0, 12);
  });
  it('humanity at ~1.9e13 W is K ≈ 0.73', () => {
    expect(kardashevK(HUMANITY_W)).toBeCloseTo(0.7279, 3);
    expect(kardashevK(HUMANITY_W).toFixed(2)).toBe('0.73');
  });
  it('extended types IV–VII sit at 1e46..1e76 W and are flagged speculative', () => {
    expect(TYPES.map((t) => t.power)).toEqual([1e16, 1e26, 1e36, 1e46, 1e56, 1e66, 1e76]);
    TYPES.forEach((t, i) => expect(kardashevK(t.power)).toBeCloseTo(i + 1, 10));
    expect(TYPES.filter((t) => t.speculative).map((t) => t.roman)).toEqual(['IV', 'V', 'VI', 'VII']);
  });
  it('powerForK inverts kardashevK', () => {
    for (const K of [0.3, 0.73, 1.5, 2.06, 4.2]) expect(kardashevK(powerForK(K))).toBeCloseTo(K, 10);
  });
  it('a complete Dyson swarm around the Sun is K ≈ 2.06', () => {
    expect(kardashevK(swarmPower(1))).toBeCloseTo(2.058, 3);
    expect(swarmPower(0.5)).toBeCloseTo(L_SUN / 2);
  });
  it('Dyson shell at 1 AU radiates at ~394 K (mid-infrared)', () => {
    expect(shellTemperature(1)).toBeGreaterThan(390);
    expect(shellTemperature(1)).toBeLessThan(397);
    expect(shellTemperature(4)).toBeCloseTo(shellTemperature(1) / 2, 6);
  });
  it('growth: 2%/yr takes ~316 years from today to Type I', () => {
    expect(yearsToReach(HUMANITY_W, 1e16, 0.02)).toBeGreaterThan(310);
    expect(yearsToReach(HUMANITY_W, 1e16, 0.02)).toBeLessThan(320);
  });
  it('crossing 100,000 ly at 0.1c takes a million years without stops', () => {
    expect(expansionYears(1e5, 0.1)).toBeCloseTo(1e6);
    expect(expansionYears(100, 0.1, 10, 500)).toBeCloseTo(1000 + 10 * 500);
  });
  it('Shkadov thruster: full L/c thrust accelerates the Sun at ~6.4e-13 m/s²', () => {
    expect(shkadovAccel(1)).toBeCloseTo(6.42e-13, 14);
  });
  it('Planck peaks follow Wien’s law (~0.5 µm for the Sun, ~7–10 µm for a Dyson swarm)', () => {
    const peak = (T: number) => { let best = 0, bl = 0; for (let l = 1e-7; l < 1e-4; l *= 1.01) { const b = planck(l, T); if (b > best) { best = b; bl = l; } } return bl; };
    expect(peak(5772) * 1e6).toBeCloseTo(0.502, 1);
    expect(peak(394) * 1e6).toBeCloseTo(7.36, 0);
  });
  it('formats watts in scientific notation', () => {
    expect(fmtW(1.9e13)).toBe('1.90×10¹³ W');
  });
});
