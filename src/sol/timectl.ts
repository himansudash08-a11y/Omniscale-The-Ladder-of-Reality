/** Pure logic for the Future Engine: time rates, URL state, number formatting for the info card. */
import * as DT from '../physics/deeptime';
import { BODIES, type BodyDef, surfaceGravity, escapeVelocity, density, solarDayHours } from '../physics/bodies';

const YR_S = 365.25 * 86400;

/** Time-rate steps in simulated years per real second. 'sweep' advances the log timeline instead. */
export const RATES: { label: string; yps: number }[] = [
  { label: 'real time', yps: 1 / YR_S },
  { label: '1 min/s', yps: 60 / YR_S },
  { label: '1 hr/s', yps: 3600 / YR_S },
  { label: '1 day/s', yps: 1 / 365.25 },
  { label: '1 wk/s', yps: 7 / 365.25 },
  { label: '1 mo/s', yps: 1 / 12 },
  { label: '1 yr/s', yps: 1 },
  { label: '100 yr/s', yps: 100 },
  { label: '10 kyr/s', yps: 1e4 },
  { label: '1 Myr/s', yps: 1e6 },
  { label: '100 Myr/s', yps: 1e8 },
  { label: '1 Gyr/s', yps: 1e9 },
  { label: 'log sweep', yps: NaN },
];
export const SWEEP = RATES.length - 1;
/** Timeline fraction per second in sweep mode: the whole bar in ~100 s. */
export const SWEEP_U_PER_S = 0.01;

/** Advance sim time t (years from now) by dt real seconds at rate index i (direction ±1). */
export function advance(t: number, i: number, dt: number, dir = 1): number {
  if (i === SWEEP) return DT.uToTime(DT.timeToU(t) + dir * SWEEP_U_PER_S * dt);
  const n = t + dir * RATES[i].yps * dt;
  return Math.max(DT.T_PAST, Math.min(DT.T_END, n));
}

export interface SolUrl {
  t: number;
  focus: string;
  s: number;
  rate: number;
  branch: DT.Branch;
  fate: DT.Fate;
  efate: DT.EarthFate;
}

export const SOL_DEFAULT: SolUrl = { t: 0, focus: 'earth', s: 1, rate: 3, branch: 'none', fate: 'heat', efate: 'engulfed' };

const BR = new Set(['none', 'A', 'B', 'C', 'D', 'E', 'F']);
const FA = new Set(['heat', 'rip', 'crunch']);
const EF = new Set(['engulfed', 'survives']);

export function parseSol(p: Record<string, string>): SolUrl {
  const o = { ...SOL_DEFAULT };
  const t = parseFloat(p.t);
  if (Number.isFinite(t)) o.t = Math.max(DT.T_PAST, Math.min(DT.T_END, t));
  if (p.focus && (p.focus in BODY_IDS || p.focus.startsWith('comet:') || p.focus.startsWith('craft:'))) o.focus = p.focus;
  if (p.scale === 'true') o.s = 0;
  const r = parseInt(p.rate, 10);
  if (r >= 0 && r < RATES.length) o.rate = r;
  if (BR.has(p.branch)) o.branch = p.branch as DT.Branch;
  if (FA.has(p.fate)) o.fate = p.fate as DT.Fate;
  if (EF.has(p.efate)) o.efate = p.efate as DT.EarthFate;
  return o;
}

/** URL params for a state: defaults are omitted (null) to keep the hash short. */
export function solParams(o: SolUrl): Record<string, string | null> {
  return {
    t: Math.abs(o.t) < 1e-3 ? null : o.t.toPrecision(6),
    focus: o.focus === SOL_DEFAULT.focus ? null : o.focus,
    scale: o.s < 0.5 ? 'true' : null,
    rate: o.rate === SOL_DEFAULT.rate ? null : String(o.rate),
    branch: o.branch === 'none' ? null : o.branch,
    fate: o.fate === 'heat' ? null : o.fate,
    efate: o.efate === 'engulfed' ? null : o.efate,
  };
}

const BODY_IDS: Record<string, BodyDef> = Object.fromEntries(BODIES.map((b) => [b.id, b]));

/** Engineering notation with ×10ⁿ superscripts. */
export function sci(v: number, digits = 3): string {
  if (v === 0 || !Number.isFinite(v)) return String(v);
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -2 && e < 5) return v.toLocaleString('en-US', { maximumSignificantDigits: digits });
  const m = v / Math.pow(10, e);
  const sup = String(e).replace(/[-0-9]/g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
  return `${m.toFixed(digits - 1)}×10${sup}`;
}

export function fmtHours(h: number): string {
  const a = Math.abs(h);
  if (a < 48) return `${a.toFixed(a < 10 ? 2 : 1)} h`;
  if (a < 24 * 800) return `${(a / 24).toFixed(1)} d`;
  return `${(a / 24 / 365.25).toFixed(1)} yr`;
}

export function fmtDays(d: number): string {
  if (d < 2) return `${(d * 24).toFixed(1)} h`;
  if (d < 800) return `${d.toFixed(d < 10 ? 2 : 1)} d`;
  return `${(d / 365.25).toFixed(d < 365.25 * 10 ? 2 : 1)} yr`;
}

/** Rows for the per-body info card (all REAL measured values). */
export function bodyRows(b: BodyDef): [string, string][] {
  const parentYear = b.parent && b.parent !== 'sun' ? 'Orbit around ' + (BODY_IDS[b.parent]?.name ?? b.parent) : 'Year (orbit)';
  const rows: [string, string][] = [
    ['Mean radius', `${sci(b.radius, 4)} km`],
    ['Mass', `${sci(b.mass)} kg`],
    ['Density', `${density(b).toFixed(0)} kg/m³`],
    ['Surface gravity', `${surfaceGravity(b).toPrecision(3)} m/s² (${(surfaceGravity(b) / 9.80665).toPrecision(2)} g)`],
    ['Escape velocity', `${escapeVelocity(b).toPrecision(3)} km/s`],
    ['Rotation (sidereal)', b.rotH ? `${fmtHours(b.rotH)}${b.rotH < 0 ? ' retrograde' : ''}` : '—'],
    ['Axial tilt', `${b.tilt.toFixed(2)}°`],
  ];
  if (b.yearD) {
    rows.push([parentYear, fmtDays(b.yearD)]);
    if (b.parent === 'sun' && b.rotH) rows.push(['Solar day', fmtHours(solarDayHours(b.rotH, b.yearD))]);
  }
  return rows;
}

/** Index of the next / previous event from time t in a sorted event list. */
export function stepEvent(events: DT.DeepEvent[], t: number, dir: 1 | -1): DT.DeepEvent | null {
  if (dir > 0) return events.find((e) => e.t > t + Math.max(1e-6, Math.abs(t) * 1e-6)) ?? null;
  for (let i = events.length - 1; i >= 0; i--) if (events[i].t < t - Math.max(1e-6, Math.abs(t) * 1e-6)) return events[i];
  return null;
}
