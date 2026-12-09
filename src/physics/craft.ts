/**
 * Approximate spacecraft trajectories (labelled APPROXIMATE in the UI):
 * real encounter dates, positions of the encountered planets from the ephemeris,
 * arcs between encounters interpolated in heliocentric polar coordinates, then a
 * straight escape towards the measured asymptote direction at the cruise speed.
 * Parker Solar Probe: its final 88-day orbit (perihelion 9.86 R☉ ≈ 0.046 AU).
 */
import { AU_KM, planetHelio, positionFromElements, ymdToDays, DEG, type Vec3, K_DEG } from './kepler';

export interface Waypoint {
  body: string;
  days: number;
}
export interface CraftDef {
  id: string;
  name: string;
  color: string;
  launch: number;
  waypoints: Waypoint[];
  /** escape asymptote (RA, Dec degrees) and speed AU/yr after the last waypoint */
  escape?: { ra: number; dec: number; auPerYr: number };
  note: string;
}

export const CRAFT: CraftDef[] = [
  {
    id: 'voyager1', name: 'Voyager 1', color: '#ffd27a', launch: ymdToDays(1977, 9, 5),
    waypoints: [{ body: 'earth', days: ymdToDays(1977, 9, 5) }, { body: 'jupiter', days: ymdToDays(1979, 3, 5) }, { body: 'saturn', days: ymdToDays(1980, 11, 12) }],
    escape: { ra: 257.5, dec: 12.1, auPerYr: 3.58 },
    note: 'Crossed the heliopause in August 2012 at ~121 AU: the first human-made object in interstellar space.',
  },
  {
    id: 'voyager2', name: 'Voyager 2', color: '#9fd8ff', launch: ymdToDays(1977, 8, 20),
    waypoints: [
      { body: 'earth', days: ymdToDays(1977, 8, 20) }, { body: 'jupiter', days: ymdToDays(1979, 7, 9) }, { body: 'saturn', days: ymdToDays(1981, 8, 26) },
      { body: 'uranus', days: ymdToDays(1986, 1, 24) }, { body: 'neptune', days: ymdToDays(1989, 8, 25) },
    ],
    escape: { ra: 299, dec: -55, auPerYr: 3.05 },
    note: 'The only spacecraft to visit Uranus and Neptune. Crossed the heliopause in November 2018.',
  },
  {
    id: 'newhorizons', name: 'New Horizons', color: '#6dffa8', launch: ymdToDays(2006, 1, 19),
    waypoints: [{ body: 'earth', days: ymdToDays(2006, 1, 19) }, { body: 'jupiter', days: ymdToDays(2007, 2, 28) }, { body: 'pluto', days: ymdToDays(2015, 7, 14) }],
    escape: { ra: 290, dec: -20.5, auPerYr: 2.9 },
    note: 'Flew past Pluto in 2015 and the Kuiper-belt object Arrokoth on 1 Jan 2019.',
  },
];

export const PARKER = {
  id: 'parker', name: 'Parker Solar Probe', color: '#ff8a5a',
  q: 0.0459, Q: 0.73, i: 3.4, node: 76.7, peri: 291, tp: ymdToDays(2024, 12, 24),
  launch: ymdToDays(2018, 8, 12),
  note: 'Closest approach to the Sun ever: 6.1 million km from the surface at ~190 km/s (24 Dec 2024). Orbit shown is its final 88-day orbit.',
};

function eqToEcl(ra: number, dec: number): Vec3 {
  const e = 23.4392911 * DEG;
  const a = ra * DEG, d = dec * DEG;
  const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  return [x, y * Math.cos(e) + z * Math.sin(e), -y * Math.sin(e) + z * Math.cos(e)];
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Heliocentric ecliptic position in AU, or null before launch. */
export function craftPosition(c: CraftDef, days: number): Vec3 | null {
  if (days < c.launch) return null;
  const w = c.waypoints;
  const pos = w.map((p) => planetHelio(p.body, p.days));
  for (let k = 0; k < w.length - 1; k++) {
    if (days <= w[k + 1].days) {
      const f = (days - w[k].days) / (w[k + 1].days - w[k].days);
      const a = pos[k], b = pos[k + 1];
      const ra = Math.hypot(a[0], a[1]), rb = Math.hypot(b[0], b[1]);
      const ta = Math.atan2(a[1], a[0]);
      let tb = Math.atan2(b[1], b[0]);
      while (tb < ta) tb += 2 * Math.PI; // prograde transfer
      // radius rises fast after a gravity assist then coasts (ease-out)
      const fr = 1 - Math.pow(1 - f, 1.6);
      const r = ra + (rb - ra) * fr;
      const th = ta + (tb - ta) * ease(f) * 0.6 + (tb - ta) * f * 0.4;
      return [r * Math.cos(th), r * Math.sin(th), a[2] + (b[2] - a[2]) * f];
    }
  }
  const last = pos[pos.length - 1];
  if (!c.escape) return last;
  const yrs = (days - w[w.length - 1].days) / 365.25;
  const dir = eqToEcl(c.escape.ra, c.escape.dec);
  // blend from the last encounter towards the asymptote over ~3 years
  const r0 = Math.hypot(last[0], last[1], last[2]);
  const u: Vec3 = [last[0] / r0, last[1] / r0, last[2] / r0];
  const bl = Math.min(1, yrs / 3);
  const d: Vec3 = [u[0] + (dir[0] - u[0]) * bl, u[1] + (dir[1] - u[1]) * bl, u[2] + (dir[2] - u[2]) * bl];
  const dn = Math.hypot(d[0], d[1], d[2]);
  const r = r0 + c.escape.auPerYr * yrs;
  return [(d[0] / dn) * r, (d[1] / dn) * r, (d[2] / dn) * r];
}

export function parkerPosition(days: number): Vec3 | null {
  if (days < PARKER.launch) return null;
  const a = (PARKER.q + PARKER.Q) / 2;
  const e = (PARKER.Q - PARKER.q) / (PARKER.Q + PARKER.q);
  const n = K_DEG / Math.pow(a, 1.5);
  return positionFromElements({ a, e, i: PARKER.i * DEG, node: PARKER.node * DEG, peri: PARKER.peri * DEG, M: n * (days - PARKER.tp) * DEG });
}

export const craftKm = (v: Vec3): Vec3 => [v[0] * AU_KM, v[1] * AU_KM, v[2] * AU_KM];
