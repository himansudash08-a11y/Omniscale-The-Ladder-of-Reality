/**
 * "True scale" ↔ "Explorer scale" mapping. s = 0 is true scale; s = 1 is explorer:
 * - heliocentric distances r → AU·√(r/AU) (Mercury 0.62, Earth 1, Jupiter 2.3, Neptune 5.5 AU);
 * - body radii R → C·√R (Earth ≈ 0.025 AU) — the Sun uses the same radial map as distances,
 *   so a red-giant Sun engulfs exactly the planets it engulfs in true scale;
 * - moon distances become multiples of the enlarged parent radius, h(x) = x (x ≤ 3) else 3 + 0.45√(x−3).
 * Lengths are interpolated linearly, radii logarithmically, so the transition is smooth.
 */
export const AU = 149_597_870.7;
export const EXPLORER_C = 46860;

export function radialMap(r: number, s: number): number {
  if (r <= 0) return 0;
  return r + (AU * Math.sqrt(r / AU) - r) * s;
}

export function explorerRadius(R: number, isSun = false): number {
  return isSun ? AU * Math.sqrt(R / AU) : EXPLORER_C * Math.sqrt(R);
}

export function displayRadius(R: number, s: number, isSun = false): number {
  return Math.exp(Math.log(R) + (Math.log(explorerRadius(R, isSun)) - Math.log(R)) * s);
}

export function moonH(x: number): number {
  return x <= 3 ? x : 3 + 0.45 * Math.sqrt(x - 3);
}

/** Display distance of a moon from its parent centre. */
export function moonDistance(a: number, parentR: number, s: number): number {
  const e = explorerRadius(parentR) * moonH(a / parentR);
  return a + (e - a) * s;
}
