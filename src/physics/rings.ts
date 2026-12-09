/**
 * Ring optical-depth profiles from measured boundaries (km from planet centre).
 * Saturn: Voyager/Cassini boundaries (D, C, B, Cassini Division with Huygens gap,
 * A with Encke and Keeler gaps, F). Values are normal opacities in 0..1, rounded.
 * Uranus/Neptune/Jupiter: narrow or faint rings at their measured radii.
 */
export type RingKind = 'saturn' | 'uranus' | 'neptune' | 'jupiter';

export const RING_EXTENT: Record<RingKind, [number, number]> = {
  saturn: [66900, 140400],
  uranus: [41000, 51800],
  neptune: [41000, 63500],
  jupiter: [100000, 129500],
};

const band = (r: number, a: number, b: number, edge = 60) => {
  const s = (x: number) => Math.max(0, Math.min(1, x));
  return s((r - a) / edge + 0.5) * s((b - r) / edge + 0.5);
};

/** Saturn's rings: opacity 0..1 at radius r (km). */
export function saturnRingOpacity(r: number): number {
  let o = 0;
  o += 0.03 * band(r, 66900, 74658, 400); // D ring
  // C ring: low, with "plateaus"
  if (r >= 74658 && r < 92000) {
    o = 0.1 + 0.05 * Math.sin(r / 900) * Math.sin(r / 2300) + (band(r, 84800, 86300, 80) + band(r, 88600, 89800, 80)) * 0.15;
    o *= band(r, 74658, 92000, 120);
  }
  // B ring: opaque, densest in the middle
  if (r >= 91900 && r < 117600) {
    const x = (r - 92000) / (117580 - 92000);
    o = Math.max(o, (0.62 + 0.33 * Math.sin(Math.PI * Math.min(1, x * 1.15)) + 0.04 * Math.sin(r / 310)) * band(r, 92000, 117580, 120));
  }
  // Cassini Division (with Huygens gap)
  if (r >= 117580 && r < 122170) o = Math.max(o, 0.08 * (1 - band(r, 117680, 118100, 40)) + 0.04 * Math.sin(r / 200) ** 2);
  // A ring with Encke and Keeler gaps
  if (r >= 122170 && r < 136775) {
    const x = (r - 122170) / (136775 - 122170);
    o = (0.58 - 0.15 * x + 0.04 * Math.sin(r / 250)) * band(r, 122170, 136775, 100);
    o *= 1 - band(r, 133409, 133745, 30);
    o *= 1 - band(r, 136485, 136527, 15);
  }
  o += 0.45 * band(r, 140130, 140230, 30); // F ring
  return Math.max(0, Math.min(1, o));
}

const URANUS = [41837, 42234, 42571, 44718, 45661, 47176, 47627, 48300, 51149];
const NEPTUNE: [number, number, number][] = [
  [41900, 1500, 0.02], // Galle (broad, faint)
  [53200, 110, 0.08], // Le Verrier
  [55200, 4000, 0.01], // Lassell
  [62932, 50, 0.12], // Adams (with arcs)
];

export function ringOpacity(kind: RingKind, r: number): number {
  switch (kind) {
    case 'saturn':
      return saturnRingOpacity(r);
    case 'uranus': {
      let o = 0;
      for (let i = 0; i < URANUS.length; i++) {
        const w = i === URANUS.length - 1 ? 60 : 12;
        o += (i === URANUS.length - 1 ? 0.7 : 0.45) * band(r, URANUS[i] - w, URANUS[i] + w, 6);
      }
      return Math.min(1, o);
    }
    case 'neptune': {
      let o = 0;
      for (const [c, w, a] of NEPTUNE) o += a * band(r, c - w / 2, c + w / 2, Math.max(8, w * 0.1));
      return Math.min(1, o);
    }
    case 'jupiter':
      return 0.02 * band(r, 122500, 129000, 400) + 0.005 * band(r, 100000, 122500, 2000);
  }
}

/** RGBA8 profile: R = opacity, G = brightness variation, B = colour (0 grey … 1 tan), A = 255. */
export function ringProfile(kind: RingKind, n = 2048): Uint8Array {
  const [a, b] = RING_EXTENT[kind];
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const r = a + ((i + 0.5) / n) * (b - a);
    const o = ringOpacity(kind, r);
    const v = 0.75 + 0.25 * Math.sin(r / 173) * Math.sin(r / 61) + 0.1 * Math.sin(r / 17);
    const tan = kind === 'saturn' ? (r > 92000 && r < 117580 ? 0.85 : r > 122170 ? 0.6 : 0.25) : 0.05;
    out[i * 4] = Math.round(o * 255);
    out[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    out[i * 4 + 2] = Math.round(tan * 255);
    out[i * 4 + 3] = 255;
  }
  return out;
}
