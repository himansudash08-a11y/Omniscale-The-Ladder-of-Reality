/** Real orbital data: J2000 mean elements (Standish, JPL), circular approximation. */
export interface Body {
  name: string;
  a: number; // semi-major axis, AU
  period: number; // sidereal orbital period, days
  L0: number; // mean longitude at J2000, degrees
  incl: number; // orbital inclination to ecliptic, degrees
  tilt: number; // axial tilt (obliquity), degrees
  radiusKm: number;
  rotation: number; // sidereal rotation period, days (negative = retrograde)
  color: [number, number]; // two hex colours for the procedural shader
  gas?: boolean;
}

export const AU_M = 1.495978707e11;
export const DAY_S = 86400;
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export const PLANETS: Body[] = [
  { name: 'Mercury', a: 0.38709927, period: 87.9691, L0: 252.25, incl: 7.005, tilt: 0.034, radiusKm: 2439.7, rotation: 58.646, color: [0x8c8580, 0x5a5550] },
  { name: 'Venus', a: 0.72333566, period: 224.701, L0: 181.98, incl: 3.395, tilt: 177.36, radiusKm: 6051.8, rotation: -243.02, color: [0xe8cf9a, 0xc9a465] },
  { name: 'Earth', a: 1.0, period: 365.256363, L0: 100.46, incl: 0.0, tilt: 23.44, radiusKm: 6371.0, rotation: 0.99726968, color: [0x2a5d9f, 0x3f7a3a] },
  { name: 'Mars', a: 1.52371034, period: 686.98, L0: 355.45, incl: 1.85, tilt: 25.19, radiusKm: 3389.5, rotation: 1.025957, color: [0xc1440e, 0x8a3a1c] },
  { name: 'Jupiter', a: 5.202887, period: 4332.59, L0: 34.4, incl: 1.303, tilt: 3.13, radiusKm: 69911, rotation: 0.41354, color: [0xd8b48a, 0x9c6b44], gas: true },
  { name: 'Saturn', a: 9.53667594, period: 10759.22, L0: 49.94, incl: 2.485, tilt: 26.73, radiusKm: 58232, rotation: 0.44401, color: [0xe8d6a8, 0xb89c6a], gas: true },
  { name: 'Uranus', a: 19.18916464, period: 30688.5, L0: 313.23, incl: 0.773, tilt: 97.77, radiusKm: 25362, rotation: -0.71833, color: [0xa6e1e8, 0x7fbcc8], gas: true },
  { name: 'Neptune', a: 30.06992276, period: 60182, L0: 304.88, incl: 1.77, tilt: 28.32, radiusKm: 24622, rotation: 0.67125, color: [0x4b70dd, 0x2e4aa8], gas: true },
];

export const MOON = { period: 27.321661, aKm: 384400, incl: 5.145, radiusKm: 1737.4 };
export const SUN_RADIUS_KM = 695700;

/** Kepler's third law with the Sun's GM: period in days for semi-major axis in AU. */
export function keplerPeriodDays(aAU: number): number {
  const GM = 1.32712440018e20; // m^3 s^-2
  const a = aAU * AU_M;
  return (2 * Math.PI * Math.sqrt((a * a * a) / GM)) / DAY_S;
}

/** Mean longitude (radians) of a body at `days` since J2000 (circular orbit). */
export function meanLongitude(b: { L0: number; period: number }, days: number): number {
  const deg = b.L0 + (360 * days) / b.period;
  return ((((deg % 360) + 360) % 360) * Math.PI) / 180;
}

/** Heliocentric ecliptic position in AU (x, y=up, z), circular inclined orbit (node at 0, approximation). */
export function heliocentric(b: Body, days: number): [number, number, number] {
  const L = meanLongitude(b, days);
  const i = (b.incl * Math.PI) / 180;
  const x = b.a * Math.cos(L);
  const zz = b.a * Math.sin(L);
  return [x, zz * Math.sin(i), -zz * Math.cos(i)];
}

/** Compressed display radius for an orbit (scene units). Logged in README as an approximation. */
export function displayOrbit(aAU: number): number {
  return 12 + 18 * Math.sqrt(aAU);
}
export function displayRadius(radiusKm: number): number {
  return Math.pow(radiusKm / 6371, 0.45);
}

export function daysSinceJ2000(date: Date): number {
  return (date.getTime() - J2000_MS) / (DAY_S * 1000);
}
export function dateFromDays(days: number): Date {
  return new Date(J2000_MS + days * DAY_S * 1000);
}
