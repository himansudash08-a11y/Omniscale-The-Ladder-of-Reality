/** Kardashev scale using Carl Sagan's continuous interpolation: K = (log10(P / W) − 6) / 10. */
export function kardashevK(powerW: number): number {
  return (Math.log10(powerW) - 6) / 10;
}
export function powerForK(K: number): number {
  return Math.pow(10, 10 * K + 6);
}

export const HUMANITY_W = 1.9e13; // ~600 EJ/yr world primary energy (2023–24)
export const L_SUN = 3.828e26; // W (IAU nominal)
export const EARTH_INTERCEPT_W = 1.74e17; // sunlight intercepted by Earth
export const MILKY_WAY_W = 2.5e10 * L_SUN; // ~2.5×10¹⁰ L☉ ≈ 9.6×10³⁶ W
export const OBS_UNIVERSE_STARLIGHT_W = 2e12 * MILKY_WAY_W * 0.5; // ~2×10¹² galaxies, typically smaller: order 10⁴⁹ W
export const C = 299792458;
export const SIGMA = 5.670374419e-8;
export const AU = 1.495978707e11;
export const LY = 9.4607e15;

export interface KType { roman: string; K: number; power: number; scope: string; speculative: boolean; definition: string }
export const TYPES: KType[] = [
  { roman: 'I', K: 1, power: 1e16, scope: 'planet', speculative: false, definition: 'All energy available on a planet (Sagan: 10¹⁶ W).' },
  { roman: 'II', K: 2, power: 1e26, scope: 'star', speculative: false, definition: 'The output of a star (Sagan: 10²⁶ W; the Sun is 3.8×10²⁶ W).' },
  { roman: 'III', K: 3, power: 1e36, scope: 'galaxy', speculative: false, definition: 'The output of a galaxy (Sagan: 10³⁶ W).' },
  { roman: 'IV', K: 4, power: 1e46, scope: 'supercluster', speculative: true, definition: 'Extension used here: +10 orders of magnitude per type. 10⁴⁶ W ≈ starlight of ~10⁹ galaxies.' },
  { roman: 'V', K: 5, power: 1e56, scope: 'universe', speculative: true, definition: 'Extension: 10⁵⁶ W — more than converting the entire observable universe’s mass to energy over its age (~10⁵² W).' },
  { roman: 'VI', K: 6, power: 1e66, scope: 'multiverse', speculative: true, definition: 'Extension: 10⁶⁶ W — would require resources beyond a single universe.' },
  { roman: 'VII', K: 7, power: 1e76, scope: 'beyond', speculative: true, definition: 'Extension: 10⁷⁶ W — pure extrapolation; physically meaningless as far as we know.' },
];

/** Years to grow from p0 to p1 at a constant fractional annual growth rate. */
export function yearsToReach(p0: number, p1: number, growth: number): number {
  return Math.log(p1 / p0) / Math.log(1 + growth);
}

/** Power captured by a Dyson swarm covering `coverage` of the sky around the Sun with conversion efficiency. */
export function swarmPower(coverage: number, efficiency = 1): number {
  return coverage * efficiency * L_SUN;
}

/** Equilibrium temperature of a Dyson shell radiating the full stellar luminosity from its outer surface. */
export function shellTemperature(radiusAU: number, luminosity = L_SUN): number {
  return Math.pow(luminosity / (4 * Math.PI * Math.pow(radiusAU * AU, 2) * SIGMA), 0.25);
}

/** Time (years) to colonise a distance (ly) at speed v (fraction of c), pausing `pause` years every `hop` ly. */
export function expansionYears(distanceLy: number, v: number, hop = 10, pause = 0): number {
  return distanceLy / v + Math.floor(distanceLy / hop) * pause;
}

/** Planck spectral radiance B_λ(T) (W·sr⁻¹·m⁻³). */
export function planck(lambdaM: number, T: number): number {
  const h = 6.62607015e-34, k = 1.380649e-23;
  return (2 * h * C * C) / Math.pow(lambdaM, 5) / (Math.exp((h * C) / (lambdaM * k * T)) - 1);
}

/** Acceleration of the Sun from a Shkadov thruster reflecting fraction `f` of its light (max L/c thrust). */
export function shkadovAccel(f = 0.5, luminosity = L_SUN, mass = 1.989e30): number {
  return (f * luminosity) / C / mass;
}

export function fmtW(p: number): string {
  const e = Math.floor(Math.log10(p));
  const m = p / Math.pow(10, e);
  const sup = String(e).split('').map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(ch)] ?? (ch === '-' ? '⁻' : ch)).join('');
  return `${m.toFixed(m < 9.95 ? 2 : 1)}×10${sup} W`;
}

export function romanFor(K: number): string {
  return K < 1 ? '0' : TYPES[Math.min(6, Math.floor(K) - 1)].roman;
}
