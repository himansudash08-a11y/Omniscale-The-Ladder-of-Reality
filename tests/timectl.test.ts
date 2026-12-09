import { describe, it, expect } from 'vitest';
import { advance, RATES, SWEEP, parseSol, solParams, SOL_DEFAULT, sci, fmtDays, bodyRows, stepEvent } from '../src/sol/timectl';
import { BODIES } from '../src/physics/bodies';
import { visibleEvents, timeToU, T_PAST } from '../src/physics/deeptime';

describe('Future Engine time control', () => {
  it('real time advances one second per second', () => {
    const t = advance(0, 0, 1);
    expect(t * 365.25 * 86400).toBeCloseTo(1, 9);
  });
  it('rates are strictly increasing', () => {
    for (let i = 1; i < SWEEP; i++) expect(RATES[i].yps).toBeGreaterThan(RATES[i - 1].yps);
  });
  it('1 Gyr/s and reverse direction', () => {
    expect(advance(0, 11, 2)).toBeCloseTo(2e9, 0);
    expect(advance(0, 6, 3, -1)).toBeCloseTo(-3, 9);
  });
  it('clamps at the formation of the Solar System', () => {
    expect(advance(-4.5e9, 11, 10, -1)).toBe(T_PAST);
  });
  it('log sweep moves a constant distance along the timeline', () => {
    const t0 = 1e6;
    const t1 = advance(t0, SWEEP, 1);
    expect(timeToU(t1) - timeToU(t0)).toBeCloseTo(0.01, 6);
    expect(t1).toBeGreaterThan(t0);
  });
});

describe('Future Engine URL state round-trips', () => {
  it('defaults produce an empty hash and parse back', () => {
    const p = solParams(SOL_DEFAULT);
    expect(Object.values(p).every((v) => v == null)).toBe(true);
    expect(parseSol({})).toEqual(SOL_DEFAULT);
  });
  it('non-default state round-trips', () => {
    const s = { t: 5.4e9, focus: 'titan', s: 0, rate: 9, branch: 'C' as const, fate: 'rip' as const, efate: 'survives' as const };
    const p = solParams(s);
    const back = parseSol(Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)) as Record<string, string>);
    expect(back.t).toBeCloseTo(5.4e9, -4);
    expect({ ...back, t: 0 }).toEqual({ ...s, t: 0 });
  });
  it('rejects junk', () => {
    const b = parseSol({ t: 'abc', focus: 'krypton', branch: 'Z', fate: 'boom', rate: '99' });
    expect(b).toEqual(SOL_DEFAULT);
  });
});

describe('info card values', () => {
  it('sci() formats powers of ten', () => {
    expect(sci(5.972e24)).toBe('5.97×10²⁴');
    expect(sci(1.5e-7)).toBe('1.50×10⁻⁷');
    expect(sci(6371, 4)).toBe('6,371');
  });
  it('fmtDays switches units', () => {
    expect(fmtDays(0.5)).toBe('12.0 h');
    expect(fmtDays(365.256)).toBe('365.3 d');
    expect(fmtDays(60190)).toBe('164.8 yr');
  });
  it('Earth card shows ~9.8 m/s², 11.2 km/s and a 24 h solar day', () => {
    const rows = Object.fromEntries(bodyRows(BODIES.find((b) => b.id === 'earth')!));
    expect(rows['Surface gravity']).toMatch(/^9\.8/);
    expect(rows['Escape velocity']).toMatch(/^11\.2/);
    expect(rows['Solar day']).toMatch(/^24\.0 h/);
  });
  it('every body produces finite rows', () => {
    for (const b of BODIES) for (const [, v] of bodyRows(b)) expect(v).not.toMatch(/NaN|Infinity/);
  });
});

describe('event stepping', () => {
  const ev = visibleEvents('none', 'heat');
  it('next event after now is in the future and previous is in the past', () => {
    expect(stepEvent(ev, 0, 1)!.t).toBeGreaterThan(0);
    expect(stepEvent(ev, 0, -1)!.t).toBeLessThan(0);
  });
  it('stepping forward from an event moves on', () => {
    const a = stepEvent(ev, 0, 1)!;
    const b = stepEvent(ev, a.t, 1)!;
    expect(b.t).toBeGreaterThan(a.t);
  });
});
