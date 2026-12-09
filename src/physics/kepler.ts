/**
 * Keplerian orbits: Kepler-equation solver, element → position, JPL planetary
 * mean elements (Standish, "Approximate Positions of the Planets", 1800–2050 AD
 * table) with secular rates, a truncated Meeus lunar theory, and comet elements.
 *
 * Frame: heliocentric ecliptic J2000, x towards the vernal equinox, z to ecliptic
 * north. Scene mapping (three.js, Y up): X = x, Y = z, Z = −y (see toScene()).
 */
export type Vec3 = [number, number, number];

export const DEG = Math.PI / 180;
export const AU_KM = 149_597_870.7;
/** Gaussian gravitational constant k in degrees/day: n = K_DEG / a^1.5 (a in AU). */
export const K_DEG = 0.9856076686;
export const J2000_JD = 2451545.0;

/** Solve M = E − e·sin E for E (elliptic, 0 ≤ e < 1). Newton–Raphson, robust up to e → 0.9999. */
export function solveKepler(M: number, e: number, tol = 1e-13): number {
  // reduce M to (−π, π]
  M = M - 2 * Math.PI * Math.floor((M + Math.PI) / (2 * Math.PI));
  let E = e < 0.8 ? M + e * Math.sin(M) : M >= 0 ? Math.PI : -Math.PI;
  for (let i = 0; i < 60; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    // damp overshoot for very eccentric orbits
    E -= Math.max(-0.5, Math.min(0.5, dE));
    if (Math.abs(dE) < tol) break;
  }
  return E;
}

export interface Elements {
  /** semi-major axis (any length unit — output is in the same unit) */
  a: number;
  e: number;
  /** inclination, longitude of ascending node, argument of periapsis: radians */
  i: number;
  node: number;
  peri: number;
  /** mean anomaly, radians */
  M: number;
}

/** Position on the orbit in the reference (ecliptic) frame. */
export function positionFromElements(el: Elements): Vec3 {
  const E = solveKepler(el.M, el.e);
  const xv = el.a * (Math.cos(E) - el.e);
  const yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  const cO = Math.cos(el.node), sO = Math.sin(el.node);
  const ci = Math.cos(el.i), si = Math.sin(el.i);
  const u = v + el.peri;
  const cu = Math.cos(u), su = Math.sin(u);
  return [r * (cO * cu - sO * su * ci), r * (sO * cu + cO * su * ci), r * (su * si)];
}

/** Orbital period (days) for a heliocentric orbit with a in AU. */
export function periodDays(aAU: number): number {
  return 360 / (K_DEG / Math.pow(aAU, 1.5));
}

// ---------------- planets: JPL mean elements ----------------
// [a, e, I, L, ϖ(long. peri), Ω] at J2000 and their rates per Julian century
type Row = [number, number, number, number, number, number];
export const JPL: Record<string, { el: Row; rate: Row }> = {
  mercury: { el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081] },
  venus: { el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418] },
  earth: { el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0] },
  mars: { el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343] },
  jupiter: { el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106] },
  saturn: { el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794] },
  uranus: { el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589] },
  neptune: { el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664] },
  pluto: { el: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684], rate: [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482] },
};

/** Secular rates are fitted to 1800–2050; beyond ±50 centuries we freeze them (mean motion continues). */
export const RATE_CLAMP_CENTURIES = 50;

export function planetElements(name: string, days: number): Elements {
  const row = JPL[name];
  if (!row) throw new Error('unknown planet ' + name);
  const T = days / 36525;
  const Tc = Math.max(-RATE_CLAMP_CENTURIES, Math.min(RATE_CLAMP_CENTURIES, T));
  const a = row.el[0] + row.rate[0] * Tc;
  const e = row.el[1] + row.rate[1] * Tc;
  const I = row.el[2] + row.rate[2] * Tc;
  const L = row.el[3] + row.rate[3] * T; // mean longitude advances without clamping
  const w = row.el[4] + row.rate[4] * Tc;
  const O = row.el[5] + row.rate[5] * Tc;
  return { a, e, i: I * DEG, node: O * DEG, peri: (w - O) * DEG, M: ((L - w) % 360) * DEG };
}

/** Heliocentric ecliptic position (AU). For 'earth' this is the Earth–Moon barycentre. */
export function planetHelio(name: string, days: number): Vec3 {
  return positionFromElements(planetElements(name, days));
}

/** Map ecliptic coordinates to the three.js scene frame (Y up = ecliptic north). */
export function toScene(v: Vec3): Vec3 {
  return [v[0], v[2], -v[1]];
}

// ---------------- the Moon (truncated Meeus ch. 47, ~0.3° / ~1000 km) ----------------
/** Geocentric ecliptic position of the Moon in km. */
export function moonGeocentric(days: number): Vec3 {
  const T = days / 36525;
  const Lp = (218.3164477 + 481267.88123421 * T) * DEG;
  const D = (297.8501921 + 445267.1114034 * T) * DEG;
  const M = (357.5291092 + 35999.0502909 * T) * DEG;
  const Mp = (134.9633964 + 477198.8675055 * T) * DEG;
  const F = (93.272095 + 483202.0175233 * T) * DEG;
  const lon =
    Lp +
    DEG *
      (6.289 * Math.sin(Mp) + 1.274 * Math.sin(2 * D - Mp) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * Mp) - 0.186 * Math.sin(M) - 0.114 * Math.sin(2 * F) - 0.059 * Math.sin(2 * D - 2 * Mp) - 0.057 * Math.sin(2 * D - M - Mp) + 0.053 * Math.sin(2 * D + Mp));
  const lat = DEG * (5.128 * Math.sin(F) + 0.28 * Math.sin(Mp + F) + 0.277 * Math.sin(Mp - F) + 0.173 * Math.sin(2 * D - F));
  const r = 385000.56 - 20905.36 * Math.cos(Mp) - 3699.11 * Math.cos(2 * D - Mp) - 2955.97 * Math.cos(2 * D) - 569.93 * Math.cos(2 * Mp);
  return [r * Math.cos(lat) * Math.cos(lon), r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat)];
}

/** Earth / Moon mass ratio. */
export const EARTH_MOON_MASS_RATIO = 81.3005678;

/** Heliocentric Earth (not barycentre), km. */
export function earthHelioKm(days: number): Vec3 {
  const b = planetHelio('earth', days);
  const m = moonGeocentric(days);
  const f = 1 / (1 + EARTH_MOON_MASS_RATIO);
  return [b[0] * AU_KM - m[0] * f, b[1] * AU_KM - m[1] * f, b[2] * AU_KM - m[2] * f];
}

// ---------------- comets ----------------
export interface CometDef {
  id: string;
  name: string;
  /** a (AU), e, i, Ω, ω in degrees, perihelion date (days since J2000) */
  a: number;
  e: number;
  i: number;
  node: number;
  peri: number;
  tp: number;
  note: string;
}

const jd = (y: number, m: number, d: number) => (Date.UTC(y, m - 1, d, 12) - Date.UTC(2000, 0, 1, 12)) / 86400000;

export const COMETS: CometDef[] = [
  { id: 'halley', name: '1P/Halley', a: 17.834, e: 0.96714, i: 162.26, node: 58.42, peri: 111.33, tp: jd(1986, 2, 9), note: 'Period ~75–76 yr, retrograde. Next perihelion July 2061.' },
  { id: 'halebopp', name: 'C/1995 O1 Hale–Bopp', a: 186, e: 0.995, i: 89.4, node: 282.47, peri: 130.59, tp: jd(1997, 4, 1), note: 'The Great Comet of 1997; period ~2,500 yr.' },
  { id: 'encke', name: '2P/Encke', a: 2.215, e: 0.847, i: 11.78, node: 334.57, peri: 186.54, tp: jd(2023, 10, 22), note: 'Shortest-period bright comet: 3.3 yr. Parent of the Taurids.' },
  { id: '67p', name: '67P/Churyumov–Gerasimenko', a: 3.463, e: 0.641, i: 7.04, node: 50.14, peri: 12.78, tp: jd(2021, 11, 2), note: 'Visited by ESA Rosetta and Philae, 2014–2016.' },
  { id: 'swifttuttle', name: '109P/Swift–Tuttle', a: 26.09, e: 0.963, i: 113.45, node: 139.38, peri: 152.98, tp: jd(1992, 12, 11), note: 'Parent of the Perseid meteor shower; period ~133 yr.' },
];

export function cometElements(c: CometDef, days: number): Elements {
  const n = K_DEG / Math.pow(c.a, 1.5);
  return { a: c.a, e: c.e, i: c.i * DEG, node: c.node * DEG, peri: c.peri * DEG, M: n * (days - c.tp) * DEG };
}

export function cometHelio(c: CometDef, days: number): Vec3 {
  return positionFromElements(cometElements(c, days));
}

export const dateToDays = (d: Date) => (d.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;
export const ymdToDays = jd;
